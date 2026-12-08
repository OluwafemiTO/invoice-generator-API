import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError } from "../../lib/error.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";

const schema = z.object({ id: z.uuid() });

// Invoices that used this client keep their copy of the details; only the link is cleared.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Params: z.infer<typeof schema> }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const { id } = request.params;

  const client = await this.prisma.clients.findFirst({ where: { id, userId } });
  if (!client) throw ApiError.notFound("Client");

  await this.prisma.clients.delete({ where: { id } });

  return sendSuccess(reply, { id });
}

export const delete_client = { handler, schema: { params: schema } };