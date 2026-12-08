import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { ApiError } from "../../lib/error.lib.js";
import { sendSuccess } from "../../lib/response.lib.js";
import {
  InvoiceInput,
  invoiceSchema,
  isUniqueViolation,
  nextFreeNumber,
  toInvoice,
  toInvoiceFields,
  toItems,
  withItems,
} from "../../lib/invoice.lib.js";
import { getOrCreateProfile } from "../../lib/profile.lib.js";

// Leave `number` out and the next one is used. Typing the number the counter is
// about to give out also moves the counter on, exactly as the app did on its own.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Body: InvoiceInput }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();
  const body = request.body;

  // you can only link one of your own saved clients
  if (body.clientId) {
    const client = await this.prisma.clients.findFirst({
      where: { id: body.clientId, userId },
      select: { id: true },
    });
    if (!client) throw ApiError.notFound("Client");
  }

  try {
    const invoice = await this.prisma.$transaction(async (tx) => {
      const profile = await getOrCreateProfile(tx, userId);
      const next = await nextFreeNumber(tx, userId, profile.invoiceSeq);

      const number = body.number ?? next.number;
      if (body.number) {
        const taken = await tx.invoices.findUnique({
          where: { userId_number: { userId, number } },
          select: { id: true },
        });
        if (taken) throw ApiError.conflict(`Invoice number ${number} is already used`);
      }

      // Using the suggested number moves the counter on, so the next one is +1.
      if (number === next.number) {
        await tx.profile.update({
          where: { id: profile.id },
          data: { invoiceSeq: next.seq + 1 },
        });
      }

      return tx.invoices.create({
        data: {
          userId,
          number,
          ...toInvoiceFields(body),
          items: { create: toItems(body.items) },
        },
        include: withItems,
      });
    });

    return sendSuccess(reply, { invoice: toInvoice(invoice) }, 201);
  } catch (e) {
    // two requests took the same number at the same moment
    if (isUniqueViolation(e)) throw ApiError.conflict("That invoice number is already used");
    throw e;
  }
}

export const create_invoice = { handler, schema: { body: invoiceSchema } };