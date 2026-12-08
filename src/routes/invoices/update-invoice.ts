import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { ApiError } from "../../lib/error.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";
import {
  InvoiceInput,
  invoiceSchema,
  isUniqueViolation,
  toInvoice,
  toInvoiceFields,
  toItems,
  withItems,
} from "../../lib/invoice.lib.js";

const params_schema = z.object({ id: z.uuid() });

// Replaces the whole invoice with what is sent, line items included.
// Leave `number` out to keep the current one. Status is changed by its own endpoint.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{
    Params: z.infer<typeof params_schema>;
    Body: InvoiceInput;
  }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const { id } = request.params;
  const body = request.body;

  const existing = await this.prisma.invoices.findFirst({
    where: { id, userId },
    select: { id: true, number: true },
  });
  if (!existing) throw ApiError.notFound("Invoice");

  if (body.clientId) {
    const client = await this.prisma.clients.findFirst({
      where: { id: body.clientId, userId },
      select: { id: true },
    });
    if (!client) throw ApiError.notFound("Client");
  }

  if (body.number && body.number !== existing.number) {
    const taken = await this.prisma.invoices.findUnique({
      where: { userId_number: { userId, number: body.number } },
      select: { id: true },
    });
    if (taken) throw ApiError.conflict(`Invoice number ${body.number} is already used`);
  }

  try {
    const invoice = await this.prisma.invoices.update({
      where: { id },
      data: {
        ...(body.number !== undefined && { number: body.number }),
        ...toInvoiceFields(body),
        items: { deleteMany: {}, create: toItems(body.items) },
      },
      include: withItems,
    });

    return sendSuccess(reply, { invoice: toInvoice(invoice) });
  } catch (e) {
    if (isUniqueViolation(e)) throw ApiError.conflict("That invoice number is already used");
    throw e;
  }
}

export const update_invoice = {
  handler,
  schema: { params: params_schema, body: invoiceSchema },
};