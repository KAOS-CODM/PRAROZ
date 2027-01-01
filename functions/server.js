require('dotenv').config();
const helmet = require("helmet");
const { connectDB, disconnectDB, getMongoReadiness, isJsonFallbackAllowed } = require('./database');
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
//const crypto = require("crypto");

const app = express();

const pagesRouter = require('./routes/pages');
const recipesRouter = require('./routes/recipes');
const commentsRouter = require('./routes/comments');
const adminRouter = require('./routes/admin');
const contactRoutes = require("./routes/contact");
const subscribeRoutes = require("./routes/subscribe");
const editorialRouter = require("./routes/editorial");
const editorialAdminRouter = require("./routes/editorialAdmin");
const { startScheduler, stopScheduler } = require("./services/editorial/scheduler");

const rateLimit = require("express-rate-limit");

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300
});

const contactLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5
});

app.disable("x-powered-by");

// Render terminates TLS at its proxy and forwards requests over http.
// Trust its X-Forwarded-* headers (one hop) so req.protocol is https;
// otherwise server-generated absolute URLs (canonical, og:image, favicon)
// come out as http:// and are blocked by the CSP img-src on https pages.
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],

        scriptSrc: [
          "'self'",
          "https://pagead2.googlesyndication.com",
          "https://*.googlesyndication.com",
          "https://googleads.g.doubleclick.net",
          "https://*.doubleclick.net",
          "https://www.googletagmanager.com",
          "https://www.google-analytics.com",
          "https://www.google.com",
          "https://www.google.com/recaptcha/",
          "https://www.gstatic.com",
          "https://www.gstatic.com/recaptcha/",
          "https://adtrafficquality.google",
          "https://*.adtrafficquality.google"
        ],

        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://fonts.googleapis.com"
        ],

        fontSrc: [
          "'self'",
          "https://fonts.gstatic.com",
          "data:"
        ],

        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          "http://localhost:3000",
          "http://127.0.0.1:3000",
          "https://res.cloudinary.com",
          "https://pagead2.googlesyndication.com",
          "https://*.googlesyndication.com",
          "https://*.doubleclick.net",
          "https://*.g.doubleclick.net",
          "https://www.google-analytics.com",
          "https:"
        ],

        connectSrc: [
          "'self'",
          "http://localhost:3000",
          "http://127.0.0.1:3000",
          "https://praroz-50094.web.app",
          "https://foodways.onrender.com",
          "https://praroz.onrender.com",
          "https://www.google-analytics.com",
          "https://region1.google-analytics.com",
          "https://pagead2.googlesyndication.com",
          "https://*.googlesyndication.com",
          "https://googleads.g.doubleclick.net",
          "https://*.doubleclick.net",
          "https://tpc.googlesyndication.com",
          "https://adtrafficquality.google",
          "https://*.adtrafficquality.google",
          "https://www.google.com",
          "https://www.google.com/recaptcha/"
        ],

        frameSrc: [
          "'self'",
          "https://googleads.g.doubleclick.net",
          "https://*.doubleclick.net",
          "https://tpc.googlesyndication.com",
          "https://*.googlesyndication.com",
          "https://www.google.com",
          "https://www.google.com/recaptcha/",
          "https://recaptcha.google.com/recaptcha/",
          "https://*.adtrafficquality.google/"
        ],

        childSrc: [
          "'self'",
          "https://googleads.g.doubleclick.net",
          "https://tpc.googlesyndication.com"
        ],

        workerSrc: [
          "'self'",
          "blob:"
        ],

        mediaSrc: [
          "'self'",
          "https:"
        ],

        objectSrc: ["'none'"],

        baseUri: ["'self'"],

        formAction: ["'self'"]
      }
    },

    permissionsPolicy: {
      features: {
        camera: [],
        microphone: [],
        geolocation: [],
        payment: []
      }
    },

    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true
    }
  })
);

/*app.use((req, res, next) => {
    res.locals.nonce = crypto.randomBytes(16).toString("base64");
    next();
});*/

function allowOrigin(reqOrigin) {
  if (!reqOrigin) return false;
  try {
    const url = new URL(reqOrigin);
    // Allow the site's own render.com domain and the legacy web.app domain
    return url.origin === 'https://foodways.onrender.com'
        || url.origin === 'https://praroz-50094.web.app'
        || url.origin.startsWith('http://localhost:3000')
        || url.origin === 'https://praroz-50094.web.app';
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin: allowOrigin,
    methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE"
    ],
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Minimal cookie parsing (no external deps)
app.use((req, _res, next) => {
  const header = req.headers.cookie;
  req.cookies = {};
  if (!header) return next();
  header.split(';').forEach((part) => {
    const [k, ...v] = part.trim().split('=');
    if (!k) return;
    req.cookies[k] = decodeURIComponent(v.join('='));
  });
  next();
});

app.get("/healthz", (_req, res) => {
  res.status(200).json({ ok: true });
});

app.get("/readyz", (_req, res) => {
  const readiness = getMongoReadiness();
  if (readiness.connected) {
    return res.status(200).json({ ok: true, ...readiness });
  }
  return res.status(503).json({ ok: false, ...readiness });
});

// Block legacy admin HTML entry points from being served as public static files.
app.use((req, res, next) => {
  const p = (req.path || '').toLowerCase();
  if (p === '/admin.html' || p === '/admin.htm') {
    return res.redirect(302, '/admin');
  }
  return next();
});

app.use(
    express.static(
        path.join(__dirname, "../public"),
        {
            index: false
        }
    )
);
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/images', express.static(path.join(__dirname, '../public/images')));

// API routers
app.use('/api', recipesRouter);
app.use('/api', commentsRouter);
app.use("/api", editorialRouter);
app.use("/api/admin", editorialAdminRouter);
app.use('/api', apiLimiter, adminRouter);
app.use('/api', contactLimiter, contactRoutes);
app.use("/api", subscribeRoutes);

// Serve static HTML with meta injection & SPA-style fallbacks
app.use(pagesRouter);

// Quick admin views guard (so /admin/* is never mistaken for /public/*.html)
app.use('/admin', express.Router());

// Extra static guard (keeps existing behavior)
app.use((req, res, next) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  // Let API routes & static assets fall through
  if (pathname.startsWith('/api/') || pathname.startsWith('/uploads/') || pathname.startsWith('/images/')) {
    return next();
  }

  // Never serve admin HTML via static fallback; admin routes are handled by pagesRouter.
  const lower = pathname.toLowerCase();
  if (lower === '/admin' || lower.startsWith('/admin/') || lower === '/adminlogin' || lower.startsWith('/adminlogin/')) {
    return next();
  }

  if (!path.extname(pathname)) {
    const htmlPath = path.join(__dirname, '../public', `${pathname}.html`);
    if (fs.existsSync(htmlPath)) {
      return res.sendFile(htmlPath);
    }
  }
  next();
});

// Final 404 handler (covers any unavailable URL/route)
app.use((req, res) => {
  // Missing static assets must not be served the HTML 404 page: a stylesheet
  // request answered with text/html is refused by strict-MIME browsers,
  // which hides the real problem (the asset simply was not deployed).
  const ext = path.extname(req.path || '').toLowerCase();
  if (ext && ext !== '.html' && ext !== '.htm') {
    return res.status(404).type('text/plain').send('Not found');
  }
  res.status(404).sendFile(path.join(__dirname, '../public/404.html'));
});

const PORT = process.env.PORT || 3000;
const SHUTDOWN_TIMEOUT_MS = Number(process.env.FOODWAYS_SHUTDOWN_TIMEOUT_MS) || 15000;

let httpServer = null;
let shutdownStarted = false;

async function closeHttpServer(server) {
  if (!server) return;
  await new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

async function shutdown(reason = "shutdown", exitCode = 0) {
  if (shutdownStarted) return;
  shutdownStarted = true;

  console.log(`Shutting down (${reason})...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out; forcing exit.");
    process.exit(exitCode || 1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    stopScheduler();
  } catch (err) {
    console.error("Failed to stop scheduler:", err && err.message ? err.message : err);
  }

  try {
    if (httpServer) {
      if (typeof httpServer.closeIdleConnections === "function") {
        httpServer.closeIdleConnections();
      }
      const closePromise = closeHttpServer(httpServer);
      const timeoutPromise = new Promise((resolve) => {
        setTimeout(() => {
          if (httpServer && typeof httpServer.closeAllConnections === "function") {
            httpServer.closeAllConnections();
          }
          resolve();
        }, SHUTDOWN_TIMEOUT_MS).unref();
      });
      await Promise.race([closePromise, timeoutPromise]);
      await closePromise.catch(() => {});
    }
  } catch (err) {
    console.error("Failed to close HTTP server:", err && err.message ? err.message : err);
  }

  try {
    await disconnectDB();
  } catch (err) {
    console.error("Failed to disconnect MongoDB:", err && err.message ? err.message : err);
    exitCode = exitCode || 1;
  }

  clearTimeout(forceExitTimer);
  process.exit(exitCode);
}

function registerShutdownHandlers() {
  const handleSignal = (signal) => {
    shutdown(signal, 0).catch((err) => {
      console.error("Shutdown error:", err && err.message ? err.message : err);
      process.exit(1);
    });
  };

  process.once("SIGINT", () => handleSignal("SIGINT"));
  process.once("SIGTERM", () => handleSignal("SIGTERM"));
}

async function startServer() {
    try {
        await connectDB();

        const readiness = getMongoReadiness();
        if (readiness.fallbackAllowed) {
            console.warn("⚠️  FOODWAYS_ALLOW_JSON_FALLBACK=true. JSON fallback is enabled. This is for isolated dev/tests only; MongoDB must remain the authoritative store for real content.");
        } else {
            console.log("Storage mode: strict MongoDB (JSON fallback disabled).");
        }

        httpServer = app.listen(PORT, "0.0.0.0", () => {
            console.log(`🚀 Server running on http://localhost:${PORT}`);
            startScheduler();
        });

        registerShutdownHandlers();
    } catch (err) {
        console.error("Failed to start server:", err && err.message ? err.message : err);
        process.exit(1);
    }
}

if (require.main === module) {
    startServer();
}

module.exports = {
    app,
    startServer,
    shutdown,
};
