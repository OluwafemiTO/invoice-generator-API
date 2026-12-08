import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError } from "../../lib/error.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";
import { toInvoice, withItems } from "../../lib/invoice.lib.js";

const schema = z.object({ id: z.uuid() });

async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Params: z.infer<typeof schema> }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const invoice = await this.prisma.invoices.findFirst({
    where: { id: request.params.id, userId },
    include: withItems,
  });
  if (!invoice) throw ApiError.notFound("Invoice");

  return sendSuccess(reply, { invoice: toInvoice(invoice) });
}

export const get_invoice = { handler, schema: { params: schema } };