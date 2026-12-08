import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError } from "../../lib/error.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";
import { statusSchema, toInvoice, withItems } from "../../lib/invoice.lib.js";

const params_schema = z.object({ id: z.uuid() });
const body_schema = z.object({ status: statusSchema });

// Moving to PAID stamps paidAt (the first time); moving anywhere else clears it.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{
    Params: z.infer<typeof params_schema>;
    Body: z.infer<typeof body_schema>;
  }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const { id } = request.params;
  const { status } = request.body;

  const existing = await this.prisma.invoices.findFirst({
    where: { id, userId },
    select: { id: true, paidAt: true },
  });
  if (!existing) throw ApiError.notFound("Invoice");

  const invoice = await this.prisma.invoices.update({
    where: { id },
    data: {
      status,
      paidAt: status === "PAID" ? (existing.paidAt ?? new Date()) : null,
    },
    include: withItems,
  });

  return sendSuccess(reply, { invoice: toInvoice(invoice) });
}

export const update_invoice_status = {
  handler,
  schema: { params: params_schema, body: body_schema },
};