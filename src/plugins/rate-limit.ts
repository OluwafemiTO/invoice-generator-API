// src/plugins/rate-limit.ts

import fp from "fastify-plugin";
import rateLimit from "@fastify/rate-limit";
import { ApiError } from "../lib/error.lib.js";

// Global limit comes from RATE_LIMIT_MAX / RATE_LIMIT_WINDOW_MS.
// A route can set a stricter one with `config: { rateLimit: { max, timeWindow } }`.
export default fp(
  async (fastify) => {
    fastify.register(rateLimit, {
      max: fastify.config.RATE_LIMIT_MAX,
      timeWindow: fastify.config.RATE_LIMIT_WINDOW_MS,
      errorResponseBuilder: () =>
        ApiError.rateLimited("Too many requests. Please try again shortly."),
    });
  },
  {
    name: "rate-limit",
    dependencies: ["env", "error-handler"],
  },
);