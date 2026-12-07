import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { sendSuccess } from "../../lib/response.lib.js";
import { ApiError } from "../../lib/error.lib.js";

async function handler(
  this: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const { id } = await request.requireAuth();

  const user = await this.prisma.users.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, createdAt: true },
  });

  if (!user) throw ApiError.notFound("User");

  return sendSuccess(reply, user);
}

export const me = { handler };