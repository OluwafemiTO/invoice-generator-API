import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError } from "../../lib/error.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";

const schema = z.object({ id: z.uuid() });

// The counter is not wound back, so a deleted number is never reused by accident.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Params: z.infer<typeof schema> }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const { id } = request.params;

  const invoice = await this.prisma.invoices.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!invoice) throw ApiError.notFound("Invoice");

  await this.prisma.invoices.delete({ where: { id } });

  return sendSuccess(reply, { id });
}

export const delete_invoice = { handler, schema: { params: schema } };