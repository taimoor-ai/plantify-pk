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
  // Public URLs of the frontend, used inside e-mails and QR codes
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  // The single QR printed on a bill encodes <PUBLIC_BILL_URL><shareCode> and opens every plant of that bill
  PUBLIC_BILL_URL: z.string().url().default('http://localhost:5173/b/'),
  // Client ko bheji jane wali quotation ka link: <PUBLIC_QUOTATION_URL><shareCode>
  PUBLIC_QUOTATION_URL: z.string().url().default('http://localhost:5173/q/'),
  // Online orders: flat delivery charge, free above this subtotal (0 disables free delivery)
  DELIVERY_CHARGE: z.coerce.number().min(0).default(250),
  FREE_DELIVERY_ABOVE: z.coerce.number().min(0).default(5000),
  // Number of reverse proxies in front of the API (needed for correct client IPs / rate limiting)
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  // When true, customers must verify their e-mail before they can log in
  REQUIRE_EMAIL_VERIFICATION: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  // Account lockout after repeated wrong passwords
  MAX_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  // SMTP. If SMTP_HOST is empty, e-mails are printed to the console (development only)
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  MAIL_FROM: z.string().default('Plantify.pk <no-reply@plantify.pk>'),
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

// Production safety checks: refuse to start with example/weak settings
if (env.NODE_ENV === 'production') {
  const problems = [];
  if (/change-me|example|secret/i.test(env.JWT_SECRET)) problems.push('JWT_SECRET looks like a placeholder');
  if (!env.SMTP_HOST) problems.push('SMTP_HOST is required (password reset / verification e-mails)');
  if (env.CLIENT_ORIGINS.includes('localhost')) problems.push('CLIENT_ORIGINS still points to localhost');
  if (problems.length) {
    console.error('Unsafe production configuration:');
    problems.forEach((p) => console.error(`  - ${p}`));
    process.exit(1);
  }
}

export default {
  ...env,
  isProd: env.NODE_ENV === 'production',
  clientOrigins: env.CLIENT_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
};
