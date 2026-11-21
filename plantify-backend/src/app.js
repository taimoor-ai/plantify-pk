// import express from 'express';
// import cors from 'cors';
// import helmet from 'helmet';
// import morgan from 'morgan';
// import env from './config/env.js';
// import routes from './routes/index.js';
// import { notFound, errorHandler } from './middleware/error.js';

// const app = express();

// app.use(helmet());
// app.use(
//   cors({
//     // Mobile apps/Postman ka Origin header nahi hota, unhe allow karo; browsers sirf listed origins
//     origin(origin, cb) {
//       if (!origin || env.clientOrigins.includes(origin)) return cb(null, true);
//       cb(new Error(`CORS: origin not allowed: ${origin}`));
//     },
//     credentials: true,
//   })
// );
// app.use(express.json({ limit: '1mb' }));
// if (!env.isProd) app.use(morgan('dev'));

// app.use('/api', routes);

// app.use(notFound);
// app.use(errorHandler);

// export default app;

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import env from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';

const app = express();

// Trust proxy when deployed behind Nginx / reverse proxy.
// Required for correct client IP and secure cookie handling.
if (env.isProd) {
  app.set('trust proxy', 1);
}

// Security headers
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin(origin, callback) {
      // Allow requests without Origin (Postman, mobile apps, server-to-server)
      if (!origin || env.clientOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS: origin not allowed: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Handle JSON request bodies
app.use(express.json({ limit: '1mb' }));

// Handle URL-encoded request bodies
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// HTTP request logging
if (!env.isProd) {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Root endpoint / API health check
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to Plantify API',
    environment: env.isProd ? 'production' : 'development',
  });
});

// API health endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Plantify API is running',
    timestamp: new Date().toISOString(),
  });
});

// Register all API routes
app.use('/api', routes);

// Handle undefined routes
app.use(notFound);

// Centralized error handler (must be last)
app.use(errorHandler);

export default app;
