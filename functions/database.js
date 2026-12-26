const dns = require("dns");
const net = require("net");
const mongoose = require("mongoose");

const DEFAULT_SERVER_SELECTION_TIMEOUT_MS = 15000;

let mongoState = "disconnected"; // disconnected | connecting | connected | disconnecting
let listenersAttached = false;
let connectPromise = null;
let dnsConfigured = false;

function isJsonFallbackAllowed() {
  return process.env.FOODWAYS_ALLOW_JSON_FALLBACK === "true";
}

function getMongoUri() {
  return process.env.MONGODB_URI;
}

function validateMongoConfig() {
  const uri = getMongoUri();
  if (!uri || !String(uri).trim()) {
    throw new Error("MONGODB_URI environment variable is required");
  }
  return String(uri);
}

function normalizeDnsServers(rawValue) {
  return String(rawValue)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isInvalidDnsServerAddress(address) {
  const ipVersion = net.isIP(address);
  if (ipVersion === 0) return "not a valid IP address";
  if (address === "0.0.0.0" || address === "::") return "unspecified address";
  return null;
}

function getConfiguredDnsServers() {
  const configured = process.env.MONGODB_DNS_SERVERS;
  if (configured === undefined || String(configured).trim() === "") {
    return { servers: null, source: "system" };
  }

  const servers = normalizeDnsServers(configured);
  if (!servers.length) {
    throw new Error("MONGODB_DNS_SERVERS is set but does not contain any DNS server addresses");
  }

  for (const server of servers) {
    const reason = isInvalidDnsServerAddress(server);
    if (reason) {
      throw new Error(`Invalid MONGODB_DNS_SERVERS address \"${server}\": ${reason}`);
    }
  }

  return { servers, source: "env" };
}

function configureMongoDns() {
  if (dnsConfigured) return;
  const { servers, source } = getConfiguredDnsServers();

  // Prefer the OS resolver by default; only override when explicitly configured.
  if (source === "system") {
    dnsConfigured = true;
    return;
  }

  dns.setServers(servers);
  dnsConfigured = true;
  console.log("Using custom DNS servers for MongoDB SRV resolution:", dns.getServers());
}

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on("connected", () => {
    mongoState = "connected";
    console.log("MongoDB connection established.");
  });

  mongoose.connection.on("disconnected", () => {
    if (mongoState !== "disconnecting") {
      mongoState = "disconnected";
      console.warn("MongoDB disconnected.");
    } else {
      mongoState = "disconnected";
    }
  });

  mongoose.connection.on("reconnecting", () => {
    mongoState = "connecting";
    console.warn("MongoDB reconnecting...");
  });

  mongoose.connection.on("error", (err) => {
    // Do not log connection strings or secrets.
    const message = err && err.message ? err.message : String(err);
    console.error("MongoDB connection error:", message);
  });
}

function getMongoState() {
  // Prefer Mongoose readyState when it gives a clear answer.
  const readyState = mongoose.connection.readyState;
  if (readyState === 1) return "connected";
  if (readyState === 2) return "connecting";
  if (readyState === 3) return "disconnecting";
  return mongoState === "connecting" ? "connecting" : "disconnected";
}

function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

function isMongoReady() {
  return isMongoConnected();
}

function getMongoConnectOptions() {
  return {
    autoIndex: true,
    serverSelectionTimeoutMS: DEFAULT_SERVER_SELECTION_TIMEOUT_MS,
    family: 4,
  };
}

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    mongoState = "connected";
    return mongoose.connection;
  }

  if (connectPromise) {
    return connectPromise;
  }

  validateMongoConfig();
  configureMongoDns();
  mongoose.set("strictQuery", false);
  attachConnectionListeners();

  mongoState = "connecting";
  const uri = validateMongoConfig();

  connectPromise = mongoose
    .connect(uri, getMongoConnectOptions())
    .then(() => {
      mongoState = "connected";
      console.log("✅ Connected to MongoDB");
      return mongoose.connection;
    })
    .catch((err) => {
      mongoState = "disconnected";
      const message = err && err.message ? err.message : String(err);
      const error = new Error(`MongoDB connection failed: ${message}`);
      error.cause = err;
      throw error;
    })
    .finally(() => {
      connectPromise = null;
    });

  return connectPromise;
}

async function disconnectDB() {
  if (mongoose.connection.readyState === 0) {
    mongoState = "disconnected";
    return;
  }

  if (mongoose.connection.readyState === 3) {
    // Already disconnecting; wait for close.
    await new Promise((resolve) => {
      mongoose.connection.once("disconnected", resolve);
    });
    return;
  }

  mongoState = "disconnecting";
  await mongoose.disconnect();
  mongoState = "disconnected";
}

function getMongoReadiness() {
  return {
    connected: isMongoConnected(),
    state: getMongoState(),
    readyState: mongoose.connection.readyState,
    fallbackAllowed: isJsonFallbackAllowed(),
  };
}

module.exports = {
  mongoose,
  connectDB,
  disconnectDB,
  isMongoConnected,
  isMongoReady,
  getMongoState,
  getMongoReadiness,
  isJsonFallbackAllowed,
  validateMongoConfig,
  getConfiguredDnsServers,
  isInvalidDnsServerAddress,
  getMongoConnectOptions,
  configureMongoDns,
  __resetMongoDnsConfigForTests() {
    dnsConfigured = false;
  },
};
