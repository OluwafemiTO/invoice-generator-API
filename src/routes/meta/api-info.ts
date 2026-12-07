import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { ERROR_CODES, errorResponse, sendSuccess } from "../../lib/index.js";
import { API_NAME, API_VERSION, ENDPOINTS, ERROR_STATUS } from "../../lib/api-docs.lib.js";
import { REFRESH_COOKIE } from "../../lib/cookies.lib.js";

async function apiInfoHandler(this: FastifyInstance, request: FastifyRequest, reply: FastifyReply) {
  // Open while developing. In production you must be signed in to see the endpoint list.
  if (this.config.NODE_ENV === "production") await request.requireAuth();

  const c = this.config;
  return sendSuccess(reply, {
    name: API_NAME,
    version: API_VERSION,
    environment: c.NODE_ENV,
    serverTime: new Date().toISOString(),
    auth: {
      scheme: "Send the access token as `Authorization: Bearer <token>`.",
      accessTokenExpiresIn: c.ACCESS_EXPIRES_IN,
      refreshTokenExpiresIn: c.REFRESH_EXPIRES_IN,
      refreshCookie: REFRESH_COOKIE,
      notes:
        "The refresh token is an httpOnly cookie, so browsers must send requests to /auth/* with credentials. Each refresh token can be used once.",
    },
    responseFormat: {
      success: "{ success: true, data: ... }",
      error: "{ success: false, error: { status, code, message, details?: [{ field, message }] } }",
    },
    errors: ERROR_STATUS,
    errorCodes: Object.values(ERROR_CODES),
    rateLimits: {
      global: `${c.RATE_LIMIT_MAX} requests per ${Math.round(c.RATE_LIMIT_WINDOW_MS / 60000)} minutes per IP`,
      perRoute: ["POST /auth/login: 5 per minute", "POST /auth/refresh: 30 per minute"],
    },
    endpoints: ENDPOINTS,
  });
}

async function healthHandler(this: FastifyInstance, _request: FastifyRequest, reply: FastifyReply) {
  try {
    await this.prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    this.log.error({ err: error }, "Health check: database unreachable");
    return reply.status(503).send(errorResponse(503, ERROR_CODES.SERVER_ERROR, "Database unavailable"));
  }
  return sendSuccess(reply, {
    status: "ok",
    database: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    time: new Date().toISOString(),
  });
}

export const api_info = { handler: apiInfoHandler };
// uptime monitors call this often, so it is exempt from rate limiting
export const health = { handler: healthHandler };