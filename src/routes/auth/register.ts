import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError, sendSuccess } from "../../lib/index.js";
import Password from "../../lib/password.js";
import { startSession } from "../../lib/auth.lib.js";
import { isUniqueViolation } from "../../lib/invoice.lib.js";

const schema = z.object({
  name: z.string("Name must be a string").trim().min(1, "Name is required").max(120),
  email: z
    .email("Email is invalid")
    .max(254, "Email must not be more than 254 characters"),
  password: z
    .string("Password must be a string")
    .min(8, "Password must be at least 8 characters")
    .max(64, "Password must be at most 64 characters"),
});

// Creates the account, fills the profile with the name and email so the first
// invoice is half done, and signs the new user in (same response as login).
async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Body: z.infer<typeof schema> }>,
  reply: FastifyReply,
) {
  if (!this.config.ALLOW_REGISTRATION) throw ApiError.forbidden("Sign-up is turned off");

  const { name, password } = request.body;
  const email = request.body.email.toLowerCase();

  const taken = await this.prisma.users.findUnique({ where: { email }, select: { id: true } });
  if (taken) throw ApiError.conflict("An account with that email already exists");

  try {
    const user = await this.prisma.users.create({
      data: {
        name,
        email,
        password: await Password.hash(password),
        profile: { create: { fromName: name, fromEmail: email } },
      },
    });

    return sendSuccess(reply, await startSession(this, reply, user), 201);
  } catch (e) {
    // two sign-ups with the same email at the same moment
    if (isUniqueViolation(e)) throw ApiError.conflict("An account with that email already exists");
    throw e;
  }
}

export const register = {
  handler,
  schema: { body: schema },
  // 10 sign-ups per hour per IP
  config: { rateLimit: { max: 10, timeWindow: "1 hour" } },
};