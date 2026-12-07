// src/lib/client.lib.ts

import { z } from "zod/v4";
import type { Clients } from "../generated/prisma/client.js";

// Plain fields, no defaults. `.partial()` on a schema with defaults would put the
// defaults back on every update (a PUT of just { name } would wipe email and address).
const clientFields = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  email: z.string().trim().max(254),
  address: z.string().trim().max(500),
});

/** Creating: email and address fall back to empty. */
export const createClientSchema = clientFields.extend({
  email: clientFields.shape.email.default(""),
  address: clientFields.shape.address.default(""),
});

/** Updating: every field is optional and nothing is filled in for you. */
export const updateClientSchema = clientFields.partial();

export function toClient(c: Clients) {
  return { id: c.id, name: c.name, email: c.email, address: c.address };
}