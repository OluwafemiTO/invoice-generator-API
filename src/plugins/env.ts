// src/plugins/env.ts

import fp from "fastify-plugin";
import { z } from "zod";
import type { StringValue } from "ms";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.url().optional(),
  REFRESH_SECRET: z.string(),
  REFRESH_EXPIRES_IN: z
    .string()
    .default("7d")
    .transform((v) => v as StringValue),
  ACCESS_SECRET: z.string(),
  ACCESS_EXPIRES_IN: z
    .string()
    .default("15m")
    .transform((v) => v as StringValue),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z
    .enum(["development", "production", "staging"])
    .default("development"),
  // Only the seed (prisma/seed.ts) reads these two.
  ADMIN_EMAIL: z.email().optional(),
  ADMIN_PASSWORD: z.string().optional(),
    // "false" turns POST /auth/register off (existing accounts keep working)
  ALLOW_REGISTRATION: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  HOST: z.string().default("0.0.0.0"),
  CORS_ORIGIN: z.string().default("*"),
  RATE_LIMIT_MAX: z.coerce.number().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(15 * 60 * 1000),
});

export type Config = z.infer<typeof schema>;

export default fp(
  async (fastify) => {
    const parsed = schema.safeParse(process.env);

    if (!parsed.success) {
      console.error("Invalid environment variables:");
      parsed.error.issues.forEach((issue) => {
        console.error(`   ${issue.path.join(".")}: ${issue.message}`);
      });
      process.exit(1);
    }

    fastify.decorate("config", parsed.data);
  },
  { name: "env" },
);

declare module "fastify" {
  export interface FastifyInstance {
    config: Config;
  }
}