import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError } from "../../lib/error.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";
import { toClient, updateClientSchema } from "../../lib/client.lib.js";

const params_schema = z.object({ id: z.uuid() });

// Changes the saved client only. Invoices already issued keep their own copy.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{
    Params: z.infer<typeof params_schema>;
    Body: z.infer<typeof updateClientSchema>;
  }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const { id } = request.params;

  const existing = await this.prisma.clients.findFirst({ where: { id, userId } });
  if (!existing) throw ApiError.notFound("Client");

  const client = await this.prisma.clients.update({
    where: { id },
    data: request.body,
  });

  return sendSuccess(reply, { client: toClient(client) });
}

export const update_client = {
  handler,
  schema: { params: params_schema, body: updateClientSchema },
};