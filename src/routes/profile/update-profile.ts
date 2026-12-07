import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { z } from "zod/v4";
import { sendSuccess } from "../../lib/response.lib.js";
import { currencySchema, textField } from "../../lib/invoice.lib.js";
import { getOrCreateProfile, toProfile } from "../../lib/profile.lib.js";

// Every field is optional: only what you send is changed.
const schema = z.object({
  from: z
    .object({ name: textField(200), email: textField(254), phone: textField(40) })
    .partial()
    .optional(),
  bank: z
    .object({ holder: textField(200), number: textField(40), bank: textField(120) })
    .partial()
    .optional(),
  notes: textField(2000).optional(),
  currency: currencySchema.optional(),
  dueDays: z.number().int().min(0).max(365).optional(),
  /** Sets the counter: the next invoice gets this sequence number. */
  nextSeq: z.number().int().min(1).max(999_999).optional(),
});

async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Body: z.infer<typeof schema> }>,
  reply: FastifyReply,
) {
  const { id } = await request.requireAuth();
  const { from, bank, notes, currency, dueDays, nextSeq } = request.body;

  const existing = await getOrCreateProfile(this.prisma, id);

  const profile = await this.prisma.profile.update({
    where: { id: existing.id },
    data: {
      ...(from?.name !== undefined && { fromName: from.name }),
      ...(from?.email !== undefined && { fromEmail: from.email }),
      ...(from?.phone !== undefined && { fromPhone: from.phone }),
      ...(bank?.holder !== undefined && { bankHolder: bank.holder }),
      ...(bank?.number !== undefined && { bankNumber: bank.number }),
      ...(bank?.bank !== undefined && { bankName: bank.bank }),
      ...(notes !== undefined && { notes }),
      ...(currency !== undefined && { currency }),
      ...(dueDays !== undefined && { dueDays }),
      ...(nextSeq !== undefined && { invoiceSeq: nextSeq }),
    },
  });

  return sendSuccess(reply, { profile: toProfile(profile) });
}

export const update_profile = { handler, schema: { body: schema } };