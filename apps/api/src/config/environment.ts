import { z } from 'zod';

const booleanFromString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  WEB_ORIGIN: z.url().default('http://localhost:4200'),
  API_BASE_URL: z.url().default('http://localhost:3000/v1'),
  DATABASE_URL: z.string().min(1).default('postgresql://aporaviz_gift:aporaviz_gift@localhost:5432/aporaviz_gift'),
  DIRECT_URL: z.string().min(1).optional(),
  PAYMENT_PROVIDER: z.enum(['mock', 'opn']).default('mock'),
  ALLOW_MOCK_PAYMENT: booleanFromString,
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  OPN_PUBLIC_KEY: z.string().default(''),
  OPN_SECRET_KEY: z.string().default(''),
  OPN_WEBHOOK_SECRET: z.string().default(''),
});

export type AppEnvironment = z.infer<typeof environmentSchema>;

export function validateEnvironment(input: Record<string, unknown>): AppEnvironment {
  if (input.NODE_ENV === 'production' && !input.DATABASE_URL) {
    throw new Error('DATABASE_URL must be set explicitly in production');
  }
  const environment = environmentSchema.parse(input);
  if (environment.NODE_ENV === 'production' && environment.ALLOW_MOCK_PAYMENT) {
    throw new Error('ALLOW_MOCK_PAYMENT must be false in production');
  }
  return environment;
}
