import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_ORIGINS: z.string().default('http://localhost:5173'),
  // QR ka link: <PUBLIC_PASSPORT_URL><code>. Website ka route (jaise https://plantify.pk/p/) yahan likho
  PUBLIC_PASSPORT_URL: z.string().url().default('http://localhost:5173/p/'),
  // Is se zyada quantity wali line ka ek batch pasport banta hai; kam ho to har plant ka alag QR
  PASSPORT_INDIVIDUAL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  // Isse kam confidence par detection ko "pehchaan nahi hui" mana jata hai
  DETECTION_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.6),
  SEED_ADMIN_NAME: z.string().default('Admin'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@plantify.pk'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('Admin@12345'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

export default {
  ...env,
  isProd: env.NODE_ENV === 'production',
  clientOrigins: env.CLIENT_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
};
