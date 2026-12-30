const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { errorHandler } = require('./middleware/errorHandler');
const { testConnection } = require('./config/db');

// Route imports
const authRoutes = require('./routes/auth.routes');
const productsRoutes = require('./routes/products.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const materialsRoutes = require('./routes/materials.routes');
const productionRoutes = require('./routes/production.routes');
const suppliersRoutes = require('./routes/suppliers.routes');
const traceabilityRoutes = require('./routes/traceability.routes');
const reportsRoutes = require('./routes/reports.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const auditRoutes = require('./routes/audit.routes');
const notificationsRoutes = require('./routes/notifications.routes');
const usersRoutes = require('./routes/users.routes');
const searchRoutes = require('./routes/search.routes');
const formulationsRoutes = require('./routes/formulations.routes');
const purchaseOrdersRoutes = require('./routes/purchase_orders.routes');
const dispatchRoutes = require('./routes/dispatch.routes');
const costingRoutes = require('./routes/costing.routes');

const app = express();

// 1. Security Headers (Helmet)
app.use(helmet({
  contentSecurityPolicy: false, // Allows flexible frontend loading in local dev
  crossOriginEmbedderPolicy: false
}));

// 2. Request Correlation ID
app.use((req, res, next) => {
  const requestId = req.headers['x-request-id'] || uuidv4();
  req.id = requestId;
  res.setHeader('X-Request-ID', requestId);
  next();
});

// 3. CORS Allowlist Configuration
const allowedOrigins = [
  process.env.CLIENT_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin '${origin}' not allowed by CORS`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-auth-token', 'X-Request-ID']
}));

// 4. Rate Limiting for Auth
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // Limit each IP to 30 login requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many login attempts. Please try again in 15 minutes.'
    }
  }
});

// 5. Body & Cookie Parsing
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(':method :url :status :res[content-length] - :response-time ms [ReqID: :res[x-request-id]]'));
}

// 6. Serve React Frontend / Static Assets
const frontendDistDir = path.join(__dirname, '../frontend/dist');
const frontendLegacyDir = path.join(__dirname, '../frontend');

// Prefer built React bundle, fallback to static legacy frontend if dist is not yet built
const fs = require('fs');
const staticDir = fs.existsSync(frontendDistDir) ? frontendDistDir : frontendLegacyDir;
app.use(express.static(staticDir));

// 7. Health Check Endpoints (Kubernetes & Enterprise Monitoring ready)
app.get(['/api/v1/health/live', '/api/health/live', '/api/health'], (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'Araiya Wellness ERP Core Engine',
    uptime: process.uptime()
  });
});

app.get(['/api/v1/health/ready', '/api/health/ready'], async (req, res) => {
  const dbOk = await testConnection();
  if (!dbOk) {
    return res.status(503).json({
      status: 'error',
      database: 'disconnected',
      message: 'Database connection failed'
    });
  }
  res.json({
    status: 'ready',
    database: 'connected',
    service: 'Araiya Wellness ERP Core Engine',
    timestamp: new Date().toISOString()
  });
});

// 8. Mount REST API Routes (v1 primary + legacy alias)
const mountRoutes = (prefix) => {
  app.use(`${prefix}/auth`, authLimiter, authRoutes);
  app.use(`${prefix}/products`, productsRoutes);
  app.use(`${prefix}/inventory`, inventoryRoutes);
  app.use(`${prefix}/materials`, materialsRoutes);
  app.use(`${prefix}/production`, productionRoutes);
  app.use(`${prefix}/suppliers`, suppliersRoutes);
  app.use(`${prefix}/purchase-orders`, purchaseOrdersRoutes);
  app.use(`${prefix}/formulations`, formulationsRoutes);
  app.use(`${prefix}/dispatch-orders`, dispatchRoutes);
  app.use(`${prefix}/traceability`, traceabilityRoutes);
  app.use(`${prefix}/reports`, reportsRoutes);
  app.use(`${prefix}/dashboard`, dashboardRoutes);
  app.use(`${prefix}/audit`, auditRoutes);
  app.use(`${prefix}/notifications`, notificationsRoutes);
  app.use(`${prefix}/users`, usersRoutes);
  app.use(`${prefix}/search`, searchRoutes);
  app.use(`${prefix}/costing`, costingRoutes);
};

mountRoutes('/api/v1');
mountRoutes('/api'); // Backward compatibility for existing integrations

// 9. Fallback SPA Routing
app.get('*', (req, res) => {
  if (req.originalUrl.startsWith('/api/')) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `API endpoint not found: ${req.method} ${req.originalUrl}`
      }
    });
  }
  res.sendFile(path.join(staticDir, 'index.html'));
});

// 10. Centralized Error Handler
app.use(errorHandler);

module.exports = app;
