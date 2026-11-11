import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    // Mobile apps/Postman ka Origin header nahi hota, unhe allow karo; browsers sirf listed origins
    origin(origin, cb) {
      if (!origin || env.clientOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS: origin not allowed: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
if (!env.isProd) app.use(morgan('dev'));
app.use("/", (req, res) => {
  res.json({ message: "Welcome to Plantify API" });
});
app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
