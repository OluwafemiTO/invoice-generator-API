import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { sendSuccess } from "../../lib/response.lib.js";
import { toClient } from "../../lib/client.lib.js";

async function handler(
  this: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  await request.requireAuth();

  const rows = await this.prisma.clients.findMany({
    orderBy: [{ name: "asc" }, { createdAt: "asc" }],
  });

  return sendSuccess(reply, { clients: rows.map(toClient) });
}

export const get_clients = { handler };