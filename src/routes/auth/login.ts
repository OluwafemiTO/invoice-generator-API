import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError, sendSuccess } from "../../lib/index.js";
import Password from "../../lib/password.js";
import { JWT } from "../../lib/JWT.js";
import { REFRESH_COOKIE, refreshCookieOptions } from "../../lib/cookies.lib.js";
import { SessionLib } from "../../lib/session.lib.js";

const schema = z.object({
  email: z
    .email("Email is invalid")
    .max(254, "Email must not be more than 254 characters"),
  password: z
    .string("Password must be a string")
    .min(6, "Password must be at least 6 characters")
    .max(64, "Password must be at most 64 characters"),
});

async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Body: z.infer<typeof schema> }>,
  reply: FastifyReply,
) {
  const { email, password } = request.body;

  // 1. Find user by email
  const user = await this.prisma.users.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!user) throw ApiError.unauthorized("Invalid Email Or Password");

  // 2. Compare passwords
  const isMatch = await Password.verify(user.password, password);
  if (!isMatch) throw ApiError.unauthorized("Invalid Email Or Password");

  // 3. Housekeeping: remove refresh tokens that have expired
  await SessionLib.deleteExpired(this.prisma);

  // 4. Issue tokens: a short-lived access JWT and a random refresh token
  const accessToken = JWT.generateAccess(this.config, { id: user.id });
  const refreshToken = await SessionLib.create(this.prisma, this.config, user.id);

  reply.setCookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions(this.config));

  return sendSuccess(reply, {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.createdAt,
    },
    accessToken,
  });
}

export const login = {
  handler,
  schema: { body: schema },
  // 5 attempts per minute per IP
  config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
};