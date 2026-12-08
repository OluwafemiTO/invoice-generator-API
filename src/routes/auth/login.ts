import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError, sendSuccess } from "../../lib/index.js";
import Password from "../../lib/password.js";
import { startSession } from "../../lib/auth.lib.js";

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

  const user = await this.prisma.users.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!user) throw ApiError.unauthorized("Invalid Email Or Password");

  const isMatch = await Password.verify(user.password, password);
  if (!isMatch) throw ApiError.unauthorized("Invalid Email Or Password");

  return sendSuccess(reply, await startSession(this, reply, user));
}

export const login = {
  handler,
  schema: { body: schema },
  // 5 attempts per minute per IP
  config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
};