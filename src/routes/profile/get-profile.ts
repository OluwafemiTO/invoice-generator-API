import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { sendSuccess } from "../../lib/response.lib.js";
import { getOrCreateProfile, toProfile } from "../../lib/profile.lib.js";

// Your details, bank account and defaults. The app copies these onto a new invoice.
async function handler(
  this: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const { id } = await request.requireAuth();

  const profile = await getOrCreateProfile(this.prisma, id);

  return sendSuccess(reply, { profile: toProfile(profile) });
}

export const get_profile = { handler };