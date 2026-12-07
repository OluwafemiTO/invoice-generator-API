import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { JWT } from "../../lib/JWT.js";
import { SessionLib } from "../../lib/session.lib.js";
import { ApiError } from "../../lib/error.lib.js";
import { REFRESH_COOKIE, refreshCookieOptions } from "../../lib/cookies.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";

// Rotates the refresh token: the one sent is used up and a new one is issued,
// together with a fresh access token.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const raw = request.cookies[REFRESH_COOKIE];
  if (!raw) throw ApiError.unauthorized("No refresh token provided");

  // 1. Find the session by the hash of the token
  const session = await SessionLib.findByToken(this.prisma, raw);
  if (!session) throw ApiError.unauthorized("Invalid refresh token");

  // 2. A used token came back: it was probably stolen, so sign the user out everywhere
  if (session.revoked) {
    await SessionLib.revokeAllForUser(this.prisma, session.userId);
    reply.clearCookie(REFRESH_COOKIE);
    throw ApiError.unauthorized("Refresh token reuse detected");
  }

  // 3. Check expiry
  if (session.expiresAt < new Date()) {
    throw ApiError.unauthorized("Session expired");
  }

  // 4. Use it up. Only one request can win this, so two refreshes at the
  //    same moment cannot both succeed.
  const won = await SessionLib.revoke(this.prisma, session.id);
  if (!won) throw ApiError.unauthorized("Invalid refresh token");

  // 5. Issue the new pair
  const refreshToken = await SessionLib.create(
    this.prisma,
    this.config,
    session.userId,
  );
  reply.setCookie(
    REFRESH_COOKIE,
    refreshToken,
    refreshCookieOptions(this.config),
  );

    const accessToken = JWT.generateAccess(this.config, { id: session.user.id });

  return sendSuccess(reply, { accessToken });
}

export const refresh = {
  handler,
  config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
};