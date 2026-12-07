import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { REFRESH_COOKIE } from "../../lib/cookies.lib.js";
import { SessionLib } from "../../lib/session.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";

async function handler(
  this: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const raw = request.cookies[REFRESH_COOKIE];

  // revoke the refresh token (does nothing if it is unknown), then clear the cookie
  if (raw) await SessionLib.revokeByToken(this.prisma, raw);

  reply.clearCookie(REFRESH_COOKIE);

  return sendSuccess(reply, null);
}

export const logout = { handler };
