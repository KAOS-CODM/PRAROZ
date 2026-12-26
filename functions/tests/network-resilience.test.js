const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

function freshDatabase() {
    const mongoose = require("mongoose");
    const resolved = require.resolve("../database");
    delete require.cache[resolved];
    mongoose.connection.removeAllListeners();
    return { database: require("../database"), mongoose };
}

function restoreEnv(original) {
    for (const [key, value] of Object.entries(original)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
}

test("dns: defaults to OS resolver when no custom DNS servers are configured", () => {
    const original = { MONGODB_DNS_SERVERS: process.env.MONGODB_DNS_SERVERS };
    delete process.env.MONGODB_DNS_SERVERS;

    const { database } = freshDatabase();
    database.__resetMongoDnsConfigForTests();
    const config = database.getConfiguredDnsServers();
    assert.deepEqual(config, { servers: null, source: "system" });

    restoreEnv(original);
});

test("dns: rejects invalid custom DNS server addresses", () => {
    const original = { MONGODB_DNS_SERVERS: process.env.MONGODB_DNS_SERVERS };
    const { database } = freshDatabase();

    process.env.MONGODB_DNS_SERVERS = "0.0.0.0";
    assert.throws(() => database.getConfiguredDnsServers(), /Invalid MONGODB_DNS_SERVERS address/);

    process.env.MONGODB_DNS_SERVERS = "::";
    assert.throws(() => database.getConfiguredDnsServers(), /Invalid MONGODB_DNS_SERVERS address/);

    process.env.MONGODB_DNS_SERVERS = "not-an-ip";
    assert.throws(() => database.getConfiguredDnsServers(), /Invalid MONGODB_DNS_SERVERS address/);

    process.env.MONGODB_DNS_SERVERS = "8.8.8.8,0.0.0.0";
    assert.throws(() => database.getConfiguredDnsServers(), /0\.0\.0\.0/);

    process.env.MONGODB_DNS_SERVERS = "   ";
    // Empty/whitespace means not configured -> system default
    const config = database.getConfiguredDnsServers();
    assert.deepEqual(config, { servers: null, source: "system" });

    restoreEnv(original);
});

test("dns: accepts explicit valid custom DNS server addresses", () => {
    const original = { MONGODB_DNS_SERVERS: process.env.MONGODB_DNS_SERVERS };
    const { database } = freshDatabase();

    process.env.MONGODB_DNS_SERVERS = "8.8.8.8, 1.1.1.1";
    const config = database.getConfiguredDnsServers();
    assert.deepEqual(config, { servers: ["8.8.8.8", "1.1.1.1"], source: "env" });

    restoreEnv(original);
});

test("mongo connect options: prefer IPv4 and use bounded selection timeout", () => {
    const { database } = freshDatabase();
    const options = database.getMongoConnectOptions();
    assert.equal(options.family, 4);
    assert.equal(options.serverSelectionTimeoutMS, 15000);
    assert.equal(options.autoIndex, true);
});

test("mongo connect: strict startup failure after timeout/selection error", async () => {
    const original = {
        MONGODB_URI: process.env.MONGODB_URI,
        FOODWAYS_ALLOW_JSON_FALLBACK: process.env.FOODWAYS_ALLOW_JSON_FALLBACK,
        MONGODB_DNS_SERVERS: process.env.MONGODB_DNS_SERVERS,
    };
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
    delete process.env.FOODWAYS_ALLOW_JSON_FALLBACK;
    delete process.env.MONGODB_DNS_SERVERS;

    const { database, mongoose } = freshDatabase();
    database.__resetMongoDnsConfigForTests();
    const originalConnect = mongoose.connect;
    mongoose.connect = async (_uri, options) => {
        // Ensure options are passed through (including family/timeout) before failing.
        assert.equal(options.family, 4);
        assert.equal(options.serverSelectionTimeoutMS, 15000);
        const err = new Error("Server selection timed out after 15000 ms");
        err.name = "MongooseServerSelectionError";
        throw err;
    };

    await assert.rejects(
        () => database.connectDB(),
        /MongoDB connection failed: Server selection timed out after 15000 ms/
    );
    assert.equal(database.isMongoConnected(), false);

    mongoose.connect = originalConnect;
    restoreEnv(original);
});

test("nodemon config: uses SIGTERM and ignores data/uploads/tests/generated files", () => {
    const configPath = path.join(__dirname, "..", "nodemon.json");
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));

    assert.equal(config.signal, "SIGTERM");
    assert.ok(Array.isArray(config.ignore));
    assert.ok(config.ignore.includes("data/**"));
    assert.ok(config.ignore.includes("uploads/**"));
    assert.ok(config.ignore.includes("tests/**"));
    assert.ok(config.ignore.some((p) => p.includes("*.log")));
    assert.ok(Array.isArray(config.watch));
    assert.ok(config.watch.includes("server.js"));
    assert.ok(config.watch.includes("routes"));
    assert.ok(config.watch.includes("services"));
});

test("server: graceful SIGTERM shutdown path closes server and disconnects DB", async () => {
    const original = {
        MONGODB_URI: process.env.MONGODB_URI,
        FOODWAYS_ALLOW_JSON_FALLBACK: process.env.FOODWAYS_ALLOW_JSON_FALLBACK,
        MONGODB_DNS_SERVERS: process.env.MONGODB_DNS_SERVERS,
    };
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/foodways_test";
    delete process.env.FOODWAYS_ALLOW_JSON_FALLBACK;
    delete process.env.MONGODB_DNS_SERVERS;

    const { database, mongoose } = freshDatabase();
    database.__resetMongoDnsConfigForTests();
    const originalConnect = mongoose.connect;
    const originalDisconnect = mongoose.disconnect;
    mongoose.connect = async () => {
        Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true, writable: true, enumerable: true });
        mongoose.connection.emit("connected");
        return mongoose.connection;
    };
    mongoose.disconnect = async () => {
        Object.defineProperty(mongoose.connection, "readyState", { value: 0, configurable: true, writable: true, enumerable: true });
        mongoose.connection.emit("disconnected");
    };

    const serverResolved = require.resolve("../server");
    delete require.cache[serverResolved];
    const serverModule = require("../server");

    // Prevent real scheduler DB work.
    const scheduler = require("../services/editorial/scheduler");
    const originalPublishDueArticles = scheduler.publishDueArticles;
    scheduler.publishDueArticles = async () => ({ published: [], failed: [], checked: 0 });

    const originalListen = serverModule.app.listen;
    const events = [];
    serverModule.app.listen = (_port, _host, cb) => {
        const fakeServer = {
            close: (cb2) => { events.push("close"); cb2 && cb2(); },
            closeIdleConnections: () => { events.push("closeIdle"); },
            closeAllConnections: () => { events.push("closeAll"); },
        };
        if (cb) cb();
        return fakeServer;
    };

    const originalExit = process.exit;
    let exitCode = null;
    process.exit = (code) => { exitCode = code; throw new Error(`process.exit:${code}`); };

    await serverModule.startServer();

    // Call shutdown directly (same path used by SIGTERM/SIGINT handlers).
    await assert.rejects(() => serverModule.shutdown("SIGTERM", 0), /process\.exit:0/);
    assert.equal(exitCode, 0);
    assert.ok(events.includes("close"));

    scheduler.publishDueArticles = originalPublishDueArticles;
    process.exit = originalExit;
    serverModule.app.listen = originalListen;
    mongoose.connect = originalConnect;
    mongoose.disconnect = originalDisconnect;
    try { delete mongoose.connection.readyState; } catch {}
    restoreEnv(original);
});
