const mongoose = require("mongoose");
const { isMongoConnected, isJsonFallbackAllowed } = require("../../database");
const fallbackStore = require("./fallbackStore");

function assertMongoAvailable() {
    if (isMongoConnected()) return;
    if (isJsonFallbackAllowed()) return;
    const err = new Error("MongoDB is not connected. The server is in strict database mode.");
    err.status = 503;
    err.code = "DB_UNAVAILABLE";
    throw err;
}

async function useMongo(operation, fallback) {
    if (!isMongoConnected()) {
        if (isJsonFallbackAllowed()) return fallback();
        assertMongoAvailable();
    }

    try {
        return await operation();
    } catch (error) {
        const isApplicationError =
            error.status ||
            error.code === "DUPLICATE_VALUE" ||
            error.name === "ValidationError" ||
            error.name === "CastError";

        if (isApplicationError) throw error;

        if (isJsonFallbackAllowed()) {
            console.error("Editorial Mongo operation failed:", error.message);
            return fallback();
        }

        throw error;
    }
}

function getValue(document, key) {
    return key.split(".").reduce((value, part) => {
        if (value === null || value === undefined) return undefined;
        return value[part];
    }, document);
}

function matchesCondition(value, condition) {
    if (condition instanceof Date) {
        const actual = new Date(value);
        return !Number.isNaN(actual.getTime()) && actual.getTime() === condition.getTime();
    }

    if (condition && typeof condition === "object" && !Array.isArray(condition)) {
        if ("$lte" in condition) {
            const actual = new Date(value);
            const expected = new Date(condition.$lte);
            if (Number.isNaN(actual.getTime()) || Number.isNaN(expected.getTime())) return false;
            if (actual.getTime() > expected.getTime()) return false;
        }

        if ("$lt" in condition) {
            const actual = new Date(value);
            const expected = new Date(condition.$lt);
            if (Number.isNaN(actual.getTime()) || Number.isNaN(expected.getTime())) return false;
            if (actual.getTime() >= expected.getTime()) return false;
        }

        if ("$gte" in condition) {
            const actual = new Date(value);
            const expected = new Date(condition.$gte);
            if (Number.isNaN(actual.getTime()) || Number.isNaN(expected.getTime())) return false;
            if (actual.getTime() < expected.getTime()) return false;
        }

        if ("$in" in condition) {
            const expected = condition.$in.map(String);
            if (Array.isArray(value)) {
                if (!value.some((item) => expected.includes(String(item)))) return false;
            } else if (!expected.includes(String(value))) {
                return false;
            }
        }

        if ("$ne" in condition && String(value) === String(condition.$ne)) {
            return false;
        }

        return true;
    }

    if (Array.isArray(value)) {
        return value.map(String).includes(String(condition));
    }

    return String(value) === String(condition);
}

function matchesFilter(document, filter = {}) {
    return Object.entries(filter).every(([key, condition]) =>
        matchesCondition(getValue(document, key), condition)
    );
}

function compareValues(a, b) {
    if (a === b) return 0;
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;

    const dateA = new Date(a);
    const dateB = new Date(b);
    const dateLikeA = a instanceof Date || /^\d{4}-\d{2}-\d{2}/.test(String(a));
    const dateLikeB = b instanceof Date || /^\d{4}-\d{2}-\d{2}/.test(String(b));

    if (dateLikeA && dateLikeB && !Number.isNaN(dateA.getTime()) && !Number.isNaN(dateB.getTime())) {
        return dateA.getTime() - dateB.getTime();
    }

    if (typeof a === "number" && typeof b === "number") return a - b;

    return String(a).localeCompare(String(b));
}

function sortItems(items, sort = {}) {
    const entries = Object.entries(sort);
    if (!entries.length) return items;

    return items.slice().sort((left, right) => {
        for (const [key, direction] of entries) {
            const result = compareValues(getValue(left, key), getValue(right, key));
            if (result !== 0) return direction < 0 ? -result : result;
        }
        return 0;
    });
}

function createRepository({
    model,
    collection,
    defaultSort = { created_at: -1 },
    uniqueFields = ["slug"],
}) {
    const duplicateError = (field) => {
        const error = new Error(`A record with this ${field} already exists.`);
        error.code = "DUPLICATE_VALUE";
        error.status = 409;
        return error;
    };

    const fallbackCreate = async (data) => {
        const document = new model(data);
        await document.validate();

        const plain = document.toObject({ depopulate: true, versionKey: false });
        plain._id = new mongoose.Types.ObjectId().toString();

        const now = new Date().toISOString();
        plain.created_at = plain.created_at || now;
        plain.updated_at = now;

        const stored = JSON.parse(JSON.stringify(plain));
        const existing = fallbackStore.readCollection(collection);

        for (const field of uniqueFields) {
            if (
                stored[field] !== undefined &&
                existing.some((item) => String(item[field]) === String(stored[field]))
            ) {
                throw duplicateError(field);
            }
        }

        fallbackStore.insert(collection, stored);
        return stored;
    };

    const applyUpdate = (document, update) => {
        const set = update.$set || Object.fromEntries(
            Object.entries(update).filter(([key]) => !key.startsWith("$"))
        );
        const inc = update.$inc || {};

        const next = { ...document, ...set };

        for (const [key, amount] of Object.entries(inc)) {
            next[key] = Number(next[key] || 0) + Number(amount);
        }

        for (const [key, values] of Object.entries(update.$addToSet || {})) {
            const list = Array.isArray(next[key]) ? next[key].slice() : [];
            const additions = Array.isArray(values) ? values : [values];

            for (const value of additions) {
                if (!list.map(String).includes(String(value))) list.push(value);
            }

            next[key] = list;
        }

        for (const [key, value] of Object.entries(update.$pull || {})) {
            if (Array.isArray(next[key])) {
                next[key] = next[key].filter((item) => String(item) !== String(value));
            }
        }

        return next;
    };

    const validateFallbackUpdate = async (next, previous, allItems) => {
        for (const field of uniqueFields) {
            if (next[field] === undefined) continue;

            const changed = String(next[field]) !== String(previous?.[field]);
            if (!changed) continue;

            if (existingItemsHaveValue(allItems, field, next[field], previous?._id)) {
                throw duplicateError(field);
            }
        }

        const document = new model(next);
        await document.validate();

        const plain = document.toObject({ depopulate: true, versionKey: false });
        plain._id = next._id;
        plain.created_at = next.created_at;
        plain.updated_at = new Date().toISOString();

        return JSON.parse(JSON.stringify(plain));
    };

    const existingItemsHaveValue = (items, field, value, currentId = null) =>
        items.some((item) =>
            String(item._id) !== String(currentId) &&
            String(item[field]) === String(value)
        );

    return {
        model,
        collection,

        async list({ filter = {}, sort = defaultSort, page = 1, limit = 20 } = {}) {
            const safePage = Math.max(1, Number(page) || 1);
            const safeLimit = Math.max(1, Number(limit) || 20);

            return useMongo(
                async () => {
                    const total = await model.countDocuments(filter);
                    const items = await model
                        .find(filter)
                        .sort(sort)
                        .skip((safePage - 1) * safeLimit)
                        .limit(safeLimit)
                        .lean();

                    return { items, total };
                },
                () => {
                    const filtered = fallbackStore
                        .readCollection(collection)
                        .filter((item) => matchesFilter(item, filter));

                    const sorted = sortItems(filtered, sort);

                    return {
                        items: sorted.slice((safePage - 1) * safeLimit, safePage * safeLimit),
                        total: sorted.length,
                    };
                }
            );
        },

        async findOne(filter = {}, { sort = {}, select = "" } = {}) {
            return useMongo(
                async () => {
                    let query = model.findOne(filter).sort(sort);
                    if (select) query = query.select(select);
                    return query.lean();
                },
                () => {
                    const items = fallbackStore
                        .readCollection(collection)
                        .filter((item) => matchesFilter(item, filter));
                    return sortItems(items, sort)[0] || null;
                }
            );
        },

        async findByIds(ids = []) {
            const values = ids.filter(Boolean).map(String);
            if (!values.length) return [];

            return useMongo(
                async () => model.find({ _id: { $in: values } }).lean(),
                () => fallbackStore
                    .readCollection(collection)
                    .filter((item) => values.includes(String(item._id)))
            );
        },

        async findById(id, { select = "" } = {}) {
            if (!id) return null;

            return useMongo(
                async () => {
                    let query = model.findById(id);
                    if (select) query = query.select(select);
                    return query.lean();
                },
                () => fallbackStore
                    .readCollection(collection)
                    .find((item) => String(item._id) === String(id)) || null
            );
        },

        async count(filter = {}) {
            return useMongo(
                async () => model.countDocuments(filter),
                () => fallbackStore
                    .readCollection(collection)
                    .filter((item) => matchesFilter(item, filter))
                    .length
            );
        },

        async create(data) {
            return useMongo(
                async () => {
                    for (const field of uniqueFields) {
                        if (data[field] && await model.exists({ [field]: data[field] })) {
                            throw duplicateError(field);
                        }
                    }

                    try {
                        const created = await model.create(data);
                        return created.toObject();
                    } catch (error) {
                        if (error && error.code === 11000) {
                            const field = Object.keys(error.keyPattern || {})[0] || "value";
                            throw duplicateError(field);
                        }
                        throw error;
                    }
                },
                () => fallbackCreate(data)
            );
        },

        async updateById(id, update) {
            const hasOperator = Object.keys(update).some((key) => key.startsWith("$"));
            const mongoUpdate = hasOperator ? update : { $set: update };

            return useMongo(
                async () => {
                    try {
                        return await model
                            .findByIdAndUpdate(id, mongoUpdate, {
                                new: true,
                                runValidators: true,
                            })
                            .lean();
                    } catch (error) {
                        if (error && error.code === 11000) {
                            const field = Object.keys(error.keyPattern || {})[0] || "value";
                            throw duplicateError(field);
                        }
                        throw error;
                    }
                },
                async () => {
                    const items = fallbackStore.readCollection(collection);
                    const index = items.findIndex((item) => String(item._id) === String(id));
                    if (index < 0) return null;

                    const next = applyUpdate(items[index], update);
                    const stored = await validateFallbackUpdate(next, items[index], items);
                    items[index] = stored;
                    fallbackStore.writeCollection(collection, items);
                    return stored;
                }
            );
        },

        async updateOne(filter, update) {
            const hasOperator = Object.keys(update).some((key) => key.startsWith("$"));
            const mongoUpdate = hasOperator ? update : { $set: update };

            return useMongo(
                async () => {
                    try {
                        return await model
                            .findOneAndUpdate(filter, mongoUpdate, {
                                new: true,
                                runValidators: true,
                            })
                            .lean();
                    } catch (error) {
                        if (error && error.code === 11000) {
                            const field = Object.keys(error.keyPattern || {})[0] || "value";
                            throw duplicateError(field);
                        }
                        throw error;
                    }
                },
                async () => {
                    const items = fallbackStore.readCollection(collection);
                    const index = items.findIndex((item) => matchesFilter(item, filter));
                    if (index < 0) return null;

                    const next = applyUpdate(items[index], update);
                    const stored = await validateFallbackUpdate(next, items[index], items);
                    items[index] = stored;
                    fallbackStore.writeCollection(collection, items);
                    return stored;
                }
            );
        },

        async deleteById(id) {
            if (!id) return null;
            return useMongo(
                async () => {
                    const deleted = await model.findByIdAndDelete(id).lean();
                    return deleted || null;
                },
                async () => {
                    const items = fallbackStore.readCollection(collection);
                    const index = items.findIndex((item) => String(item._id) === String(id));
                    if (index < 0) return null;
                    const [deleted] = items.splice(index, 1);
                    fallbackStore.writeCollection(collection, items);
                    return deleted || null;
                }
            );
        },
    };
}

module.exports = {
    createRepository,
    matchesFilter,
    sortItems,
};
