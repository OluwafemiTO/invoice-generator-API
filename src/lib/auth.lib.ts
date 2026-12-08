// src/lib/auth.lib.ts

import type { FastifyInstance, FastifyReply } from "fastify";
import { JWT } from "./JWT.js";
import { SessionLib } from "./session.lib.js";
import { REFRESH_COOKIE, refreshCookieOptions } from "./cookies.lib.js";

/**
 * Signs a user in: clears expired sessions, sets the refresh cookie, and returns
 * what the app needs ({ user, accessToken }).
 */
export async function startSession(
  fastify: FastifyInstance,
  reply: FastifyReply,
  user: { id: string; name: string; email: string; createdAt: Date },
) {
  await SessionLib.deleteExpired(fastify.prisma);

  const accessToken = JWT.generateAccess(fastify.config, { id: user.id });
  const refreshToken = await SessionLib.create(fastify.prisma, fastify.config, user.id);

  reply.setCookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions(fastify.config));

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.createdAt,
    },
    accessToken,
  };
}