// src/plugins/cors.ts

import fp from "fastify-plugin";
import cors from "@fastify/cors";

/** "https://A.com, https://b.com/" -> ["https://a.com", "https://b.com"] */
function parseOrigins(raw: string): string[] {
  return raw
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);
}

export default fp(
  async (fastify) => {
    const isProd = fastify.config.NODE_ENV === "production";
    const configured = parseOrigins(fastify.config.CORS_ORIGIN);
    const allowAny = !isProd && configured.includes("*"); // development convenience only
    const allowedOrigins = configured.filter((o) => o !== "*");

    fastify.log.info({ allowedOrigins, allowAny }, "CORS configured");
    if (isProd && allowedOrigins.length === 0) {
      fastify.log.warn("CORS_ORIGIN has no usable address: every browser request will be blocked");
    }

    await fastify.register(cors, {
      origin: (origin, callback) => {
        // No Origin header means it is not a browser (curl, server to server): allow.
        if (!origin || allowAny || allowedOrigins.includes(origin.toLowerCase())) {
          callback(null, true);
          return;
        }
        fastify.log.warn({ origin, allowedOrigins }, "CORS: origin not allowed");
        callback(null, false); // browser from an unknown site: no CORS headers, so it is blocked
      },
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
      // the refresh token is an httpOnly cookie; browsers only use it cross-origin with this
      credentials: true,
      maxAge: 3600, // browsers remember the preflight answer for an hour
    });
  },
  {
    name: "cors",
    dependencies: ["env", "error-handler"],
  },
);