import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { sendSuccess } from "../../lib/response.lib.js";
import { createClientSchema, toClient } from "../../lib/client.lib.js";

async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Body: z.infer<typeof createClientSchema> }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const client = await this.prisma.clients.create({
    data: { ...request.body, userId },
  });

  return sendSuccess(reply, { client: toClient(client) }, 201);
}

export const create_client = { handler, schema: { body: createClientSchema } };