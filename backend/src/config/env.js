const { z } = require('zod');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().optional(),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL'),
  CHAPA_SECRET_KEY: z.string().min(1, 'CHAPA_SECRET_KEY is required'),
  CHAPA_WEBHOOK_SECRET: z.string().min(1, 'CHAPA_WEBHOOK_SECRET is required'),
  PRESCRIPTION_SIGNATURE_SECRET: z.string().optional(),
  RECEIPT_SIGNATURE_SECRET: z.string().optional(),
  LOG_LEVEL: z.string().optional(),
  MAX_FAILED_LOGIN_ATTEMPTS: z.string().optional(),
  LOGIN_LOCKOUT_MINUTES: z.string().optional(),
});

const validateEnv = () => {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const summary = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Environment validation failed:\n${summary}`);
  }

  if (parsed.data.NODE_ENV === 'production') {
    if (!parsed.data.PRESCRIPTION_SIGNATURE_SECRET || parsed.data.PRESCRIPTION_SIGNATURE_SECRET.length < 16) {
      throw new Error('Environment validation failed:\nPRESCRIPTION_SIGNATURE_SECRET must be set and at least 16 characters in production');
    }
    if (!parsed.data.RECEIPT_SIGNATURE_SECRET || parsed.data.RECEIPT_SIGNATURE_SECRET.length < 16) {
      throw new Error('Environment validation failed:\nRECEIPT_SIGNATURE_SECRET must be set and at least 16 characters in production');
    }
  }

  return parsed.data;
};

module.exports = { validateEnv };
