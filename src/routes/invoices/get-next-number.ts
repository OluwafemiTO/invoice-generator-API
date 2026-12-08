import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { sendSuccess } from "../../lib/response.lib.js";
import { nextFreeNumber } from "../../lib/invoice.lib.js";
import { getOrCreateProfile } from "../../lib/profile.lib.js";

// The number a new invoice would get. Does not use it up.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const profile = await getOrCreateProfile(this.prisma, userId);
  const { number } = await nextFreeNumber(this.prisma, userId, profile.invoiceSeq);

  return sendSuccess(reply, { number });
}

export const get_next_number = { handler };