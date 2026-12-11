import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

const envFile =
  process.env.NODE_ENV === 'test' &&
    fs.existsSync(path.resolve(process.cwd(), '.env.test'))
    ? '.env.test'
    : '.env';

dotenv.config({
  path: path.resolve(process.cwd(), envFile),
  override: process.env.NODE_ENV === 'test',
});

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  TWILIO_ACCOUNT_SID: z.string().min(1),
  TWILIO_AUTH_TOKEN: z.string().min(1),
  TWILIO_PHONE_NUMBER: z.string().min(1),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  LLM_BASE_URL: z.string().url().default('http://localhost:8000'),
  LLM_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
});

export const env = envSchema.parse(process.env);

export type Env = z.infer<typeof envSchema>;
