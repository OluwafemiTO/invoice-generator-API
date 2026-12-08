import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod/v4";
import { Prisma } from "../../generated/prisma/client.js";
import { sendSuccess } from "../../lib/response.lib.js";
import { statusSchema, toInvoiceSummary } from "../../lib/invoice.lib.js";

const schema = z.object({
  status: statusSchema.optional(),
  client_id: z.uuid().optional(),
  /** Searches the number, the client name and the project. */
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(20),
});

async function handler(
  this: FastifyInstance,
  request: FastifyRequest<{ Querystring: z.infer<typeof schema> }>,
  reply: FastifyReply,
) {
  const { id: userId } = await request.requireAuth();

  const { status, client_id, q, page, per_page } = request.query;

  const where: Prisma.InvoicesWhereInput = {
    userId,
    ...(status && { status }),
    ...(client_id && { clientId: client_id }),
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { clientName: { contains: q, mode: "insensitive" } },
        { project: { contains: q, mode: "insensitive" } },
      ],
    }),
  };

  const [rows, total] = await Promise.all([
    this.prisma.invoices.findMany({
      where,
      include: { items: true },
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * per_page,
      take: per_page,
    }),
    this.prisma.invoices.count({ where }),
  ]);

  return sendSuccess(reply, {
    invoices: rows.map(toInvoiceSummary),
    total,
    page,
    perPage: per_page,
  });
}

export const get_invoices = { handler, schema: { querystring: schema } };