import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(7),
  APP_ORIGIN: z.string().default('http://localhost:5173'),
  COOKIE_SECURE: bool,
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Brevo API key: send email over HTTPS (port 443). Use this where SMTP ports are blocked (Render free). */
  BREVO_API_KEY: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().default('Lock-in <no-reply@example.com>'),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  AUTH_RATE_LIMIT_WINDOW_MIN: z.coerce.number().int().positive().default(15),
  /** Requests per IP per window for the whole /api/v1 (a safety net against floods and scrapers). */
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  API_RATE_LIMIT_WINDOW_MIN: z.coerce.number().int().positive().default(1),
  /** Serve /api/docs and /api/openapi.json. Default: on, except in production. */
  API_DOCS: z.enum(['true', 'false', '1', '0', '']).optional(),
  /** Secret for POST /api/v1/internal/cron/tick (an outside scheduler). Empty = that route is off. */
  CRON_SECRET: z
    .string()
    .optional()
    .default('')
    .refine((v) => v === '' || v.length >= 32, 'CRON_SECRET must be empty or at least 32 characters'),
  /** Run the hourly job inside this server with node-cron. Off in tests. */
  CRON_ENABLED: bool.default(true),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type Env = Omit<z.infer<typeof schema>, 'API_DOCS'> & { appOrigins: string[]; apiDocs: boolean };

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment variables:\n${lines}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
    throw new Error('COOKIE_SECURE must be true in production');
  }
  const appOrigins = env.APP_ORIGIN.split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const { API_DOCS, ...rest } = env;
  const apiDocs = API_DOCS ? API_DOCS === 'true' || API_DOCS === '1' : env.NODE_ENV !== 'production';
  return { ...rest, appOrigins, apiDocs };
}

let cached: Env | null = null;
export function env(): Env {
  cached ??= loadEnv();
  return cached;
}
/** Tests only: forget the cached env so changes to process.env are picked up. */
export function resetEnvCache() {
  cached = null;
}
