const fs = require("fs");
const path = require("path");

function getDataDir() {
    const configured = process.env.FOODWAYS_EDITORIAL_DATA_DIR;
    return configured
        ? path.resolve(configured)
        : path.join(__dirname, "..", "..", "data", "editorial");
}

function fileFor(collection) {
    if (!/^[a-z0-9_-]+$/i.test(collection)) {
        throw new Error("Invalid editorial collection name.");
    }
    return path.join(getDataDir(), `${collection}.json`);
}

function readCollection(collection) {
    const file = fileFor(collection);
    if (!fs.existsSync(file)) return [];

    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!Array.isArray(parsed)) {
        throw new Error(`Editorial collection ${collection} is not an array.`);
    }
    return parsed;
}

function writeCollection(collection, items) {
    if (!Array.isArray(items)) {
        throw new Error("Editorial collection must be an array.");
    }

    const file = fileFor(collection);
    fs.mkdirSync(path.dirname(file), { recursive: true });

    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(items, null, 2), "utf8");
    fs.renameSync(temp, file);
}

function find(collection, predicate = () => true) {
    return readCollection(collection).filter(predicate);
}

function insert(collection, document) {
    const items = readCollection(collection);
    items.push(document);
    writeCollection(collection, items);
    return document;
}

module.exports = {
    getDataDir,
    fileFor,
    readCollection,
    writeCollection,
    find,
    insert,
};
