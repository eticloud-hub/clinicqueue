import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';

import { errorHandler } from './middleware/errorHandler.js';

// Security middleware configuration
const app = express();
app.use(helmet());
const allowedCorsOrigins = (
  process.env.CORS_ORIGINS ||
  process.env.CORS_ORIGIN ||
  process.env.FRONTEND_URL ||
  'http://localhost:5173'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedCorsOrigins,
    credentials: true,
  })
);
app.use(rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
}));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
// mongoSanitize removed due to incompatibility with Express 5

// API v1 routes
import { apiRoutes } from './routes/api.js';
app.use('/api/v1', apiRoutes);

// Twilio webhook (no auth - inbound from Twilio)
import { twilioWebhookHandler } from './services/twilioWebhookService.js';
app.post('/webhook/twilio', twilioWebhookHandler);

// Global error handler (mounted last)
app.use(errorHandler);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

export { app };