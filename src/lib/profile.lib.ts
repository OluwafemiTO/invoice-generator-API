// src/lib/profile.lib.ts

import type { Prisma, Profile } from "../generated/prisma/client.js";
import { formatInvoiceNumber } from "./invoice.lib.js";

/** The owner's profile. Made on first use if the seed has not made it. */
export function getOrCreateProfile(db: Prisma.TransactionClient, userId: string) {
  return db.profile.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export function toProfile(p: Profile) {
  return {
    from: { name: p.fromName, email: p.fromEmail, phone: p.fromPhone },
    bank: { holder: p.bankHolder, number: p.bankNumber, bank: p.bankName },
    notes: p.notes,
    currency: p.currency,
    dueDays: p.dueDays,
    nextSeq: p.invoiceSeq,
    nextNumber: formatInvoiceNumber(p.invoiceSeq),
  };
}