// src/lib/invoice.lib.ts

import { z } from "zod/v4";
import { Prisma } from "../generated/prisma/client.js";
import type { InvoiceItems, Invoices } from "../generated/prisma/client.js";

type Dec = Prisma.Decimal;
const D = Prisma.Decimal;

// ---- small validators -------------------------------------------------------

/** A trimmed string with a maximum length. */
export const textField = (max: number) => z.string().trim().max(max);

const money = z.number().min(0).max(999_999_999_999);

/** "2026-12-07" */
const dateString = z.iso.date();
export const toDbDate = (s: string) => new Date(`${s}T00:00:00.000Z`);
export const fromDbDate = (d: Date) => d.toISOString().slice(0, 10);

export const currencySchema = z.enum(["NGN", "USD"]);
export const statusSchema = z.enum(["DRAFT", "SENT", "PAID", "VOID"]);

// ---- request body -----------------------------------------------------------
// The shape matches the Flutter app's Invoice.toJson(), so the app can send it as it is.
// Email fields are not checked as emails: they are free text while you type.

const itemSchema = z.object({
  desc: textField(500).default(""),
  qty: z.number().min(0).max(999_999_999),
  rate: money,
});

const clientSchema = z.object({
  name: textField(200).default(""),
  email: textField(254).default(""),
  address: textField(500).default(""),
});

const bankSchema = z.object({
  holder: textField(200).default(""),
  number: textField(40).default(""),
  bank: textField(120).default(""),
});

const senderSchema = z.object({
  name: textField(200).default(""),
  email: textField(254).default(""),
  phone: textField(40).default(""),
});

/** Used by POST /invoices and PUT /invoices/:id (PUT replaces the whole invoice). */
export const invoiceSchema = z.object({
  /** Leave out on create to get the next number. */
  number: z.string().trim().min(1).max(40).optional(),
  issue: dateString,
  due: dateString,
  currency: currencySchema,
  project: textField(300).default(""),
  /** Links the invoice to a saved client. The details below are still what gets stored. */
  clientId: z.uuid().nullable().optional(),
  client: clientSchema.default({ name: "", email: "", address: "" }),
  items: z.array(itemSchema).min(1, "Add at least one line item").max(100),
  deposit: money.default(0),
  bank: bankSchema.default({ holder: "", number: "", bank: "" }),
  from: senderSchema.default({ name: "", email: "", phone: "" }),
  notes: textField(2000).default(""),
});

export type InvoiceInput = z.infer<typeof invoiceSchema>;

// ---- request body -> database ----------------------------------------------

/** Every column of an invoice except its number and items. */
export function toInvoiceFields(b: InvoiceInput) {
  return {
    issueDate: toDbDate(b.issue),
    dueDate: toDbDate(b.due),
    currency: b.currency,
    project: b.project,
    clientId: b.clientId ?? null,
    clientName: b.client.name,
    clientEmail: b.client.email,
    clientAddress: b.client.address,
    deposit: b.deposit,
    bankHolder: b.bank.holder,
    bankNumber: b.bank.number,
    bankName: b.bank.bank,
    fromName: b.from.name,
    fromEmail: b.from.email,
    fromPhone: b.from.phone,
    notes: b.notes,
  };
}

/** Line items in the order they were sent. */
export function toItems(items: InvoiceInput["items"]) {
  return items.map((it, position) => ({
    position,
    description: it.desc,
    qty: it.qty,
    rate: it.rate,
  }));
}

/** Load items in their typed order. */
export const withItems = {
  items: { orderBy: { position: "asc" as const } },
};

// ---- invoice numbers --------------------------------------------------------

/** INV-2026-001 */
export function formatInvoiceNumber(seq: number, year = new Date().getUTCFullYear()) {
  return `INV-${year}-${String(seq).padStart(3, "0")}`;
}

/**
 * The first number at or after [startSeq] that this user has not used yet.
 * Skips over numbers you typed by hand so the counter never gets stuck.
 */
export async function nextFreeNumber(
  db: Prisma.TransactionClient,
  userId: string,
  startSeq: number,
) {
  let seq = startSeq;
  let number = formatInvoiceNumber(seq);
  while (
    await db.invoices.findUnique({
      where: { userId_number: { userId, number } },
      select: { id: true },
    })
  ) {
    seq++;
    number = formatInvoiceNumber(seq);
  }
  return { number, seq };
}

export function isUniqueViolation(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

// ---- totals -----------------------------------------------------------------

/**
 * Each line is qty x rate rounded to 2 places, then added up with exact decimals.
 * The deposit can never take the balance below zero.
 */
export function totals(items: { qty: Dec; rate: Dec }[], deposit: Dec) {
  const subtotal = items.reduce(
    (sum, i) => sum.add(i.qty.mul(i.rate).toDecimalPlaces(2)),
    new D(0),
  );
  const applied = deposit.lessThan(subtotal) ? deposit : subtotal;
  return {
    subtotal: subtotal.toNumber(),
    depositApplied: applied.toNumber(),
    balance: subtotal.sub(applied).toNumber(),
  };
}

// ---- database -> response ---------------------------------------------------

type InvoiceRow = Invoices & { items: InvoiceItems[] };

/** The full invoice, in the same shape the Flutter app saves and loads. */
export function toInvoice(row: InvoiceRow) {
  const items = [...row.items].sort((a, b) => a.position - b.position);
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    issue: fromDbDate(row.issueDate),
    due: fromDbDate(row.dueDate),
    paidAt: row.paidAt,
    currency: row.currency,
    project: row.project,
    clientId: row.clientId,
    client: {
      name: row.clientName,
      email: row.clientEmail,
      address: row.clientAddress,
    },
    items: items.map((i) => ({
      desc: i.description,
      qty: i.qty.toNumber(),
      rate: i.rate.toNumber(),
      amount: i.qty.mul(i.rate).toDecimalPlaces(2).toNumber(),
    })),
    deposit: row.deposit.toNumber(),
    bank: {
      holder: row.bankHolder,
      number: row.bankNumber,
      bank: row.bankName,
    },
    from: {
      name: row.fromName,
      email: row.fromEmail,
      phone: row.fromPhone,
    },
    notes: row.notes,
    ...totals(items, row.deposit),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** One row of the invoice list: no line items, just what the history list shows. */
export function toInvoiceSummary(row: InvoiceRow) {
  const { subtotal, balance } = totals(row.items, row.deposit);
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    issue: fromDbDate(row.issueDate),
    due: fromDbDate(row.dueDate),
    currency: row.currency,
    project: row.project,
    clientName: row.clientName,
    subtotal,
    balance,
    createdAt: row.createdAt,
  };
}