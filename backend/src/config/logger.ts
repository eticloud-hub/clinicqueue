import pino from 'pino';
import { env, type Env } from './env.js';

const sensitiveFields = ['phone', 'phone_number', 'phoneNumber', 'password', 'passwordHash', 'token', 'reasonText'];

function redactSensitive(data: unknown, maxDepth = 5): unknown {
  if (maxDepth <= 0) return '[MAX_DEPTH]';
  if (data === null || data === undefined) return data;
  if (typeof data !== 'object') return data;

  if (Array.isArray(data)) {
    return data.map(item => redactSensitive(item, maxDepth - 1));
  }

  const redacted: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const lowerKey = key.toLowerCase();
    if (sensitiveFields.some(field => lowerKey.includes(field.toLowerCase()))) {
      redacted[key] = '[REDACTED]';
    } else {
      redacted[key] = redactSensitive(value, maxDepth - 1);
    }
  }
  return redacted;
}

const logger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: [
    'phone',
    'phone_number',
    'phoneNumber',
    'password',
    'passwordHash',
    'token',
    'reasonText',
    'recipientPhone',
    'patientPhone',
    'bookingToken',
  ],
  timestamp: () => `,"time":"${new Date().toISOString()}"`,
  formatters: {
    level: (label) => ({ level: label }),
  },
});

export { logger };
export type { Env };