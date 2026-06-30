// index.js - Fitbod Backend API Server Entry Point
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const config = require('./config');
const routes = require('./routes');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

// === Security Middleware ===
app.use(helmet({
  contentSecurityPolicy: false, // Disable CSP for API responses
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(cors({
  origin: config.isProduction 
    ? [/\.fitbod\.com$/, /\.supabase\.co$/]
    : '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Fitbit-Signature'],
  credentials: true,
}));

// === Body Parsing ===
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// === Request Logging ===
app.use((req, _res, next) => {
  const start = Date.now();
  _res.on('finish', () => {
    const duration = Date.now() - start;
    if (req.path !== '/health') {
      console.log(`${req.method} ${req.path} ${_res.statusCode} ${duration}ms`);
    }
  });
  next();
});

// === API Routes ===
app.use('/', routes);

// === Error Handling ===
app.use(notFound);
app.use(errorHandler);

// === Server Startup ===
if (require.main === module) {
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`
╔══════════════════════════════════════════════════════╗
║                 Fitbod API Server                    ║
╠══════════════════════════════════════════════════════╣
║  Status:   Running                                   ║
║  Port:     ${String(config.port).padEnd(39)}║
║  Env:      ${config.nodeEnv.padEnd(39)}║
║  Supabase: ${config.supabase.url ? '✅ Configured'.padEnd(33) : '⚠️  Not configured'.padEnd(33)}║
║  Fitbit:   ${config.fitbit.clientId.includes('PLACEHOLDER') ? '⚠️  Not configured'.padEnd(33) : '✅ Configured'.padEnd(33)}║
╚══════════════════════════════════════════════════════╝
    `);
  });

  // Graceful shutdown
  const shutdown = (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
    // Force close after 10s
    setTimeout(() => {
      console.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  module.exports = { app, server };
} else {
  // Export for testing
  module.exports = { app };
}