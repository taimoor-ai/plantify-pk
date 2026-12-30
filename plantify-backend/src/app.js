import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import env from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';
import sanitize from './middleware/sanitize.js';
import ApiError from './utils/ApiError.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const allowedOrigins = [
  "http://localhost:1420",
  "http://localhost:1421",
  "http://127.0.0.1:1420",
  "http://localhost:5173",
  "http://tauri.localhost"
];


app.use(
  cors({
    origin: (origin, callback) => {
      console.log("Incoming Origin:", origin);

      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.error("Blocked Origin:", origin);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);
app.disable('x-powered-by');
if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY); // correct client IPs behind a proxy

app.use(helmet());

app.use(express.json({ limit: '200kb' }));
app.use(sanitize);
if (!env.isProd) app.use(morgan('dev'));

// Global safety net (per IP); stricter limits are applied on sensitive routes
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please slow down' },
  })
);

// Live branch map (static page). Only this page may load Leaflet and OpenStreetMap tiles.
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
app.get('/map', (_req, res) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; img-src 'self' data: https://tile.openstreetmap.org https://cdnjs.cloudflare.com; connect-src 'self'"
  );
  res.sendFile(path.join(publicDir, 'map.html'));
});
app.get('/map/app.js', (_req, res) => res.sendFile(path.join(publicDir, 'map.js')));

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
