// src/lib/api-docs.lib.ts
//
// The list returned by GET /api. Keep it in step with src/routes.ts: on startup the
// server logs a warning for any registered route that is missing from ENDPOINTS.

import { ERROR_CODES } from "./error-codes.lib.js";

export const API_NAME = "Invoice Generator API";
export const API_VERSION = "1.0.0"; // bump by hand when the API changes

export type Access = "public" | "auth";

export interface EndpointDoc {
  group: "Meta" | "Auth" | "Profile" | "Clients" | "Invoices";
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  access: Access; // public = no sign-in, auth = the signed-in owner
  summary: string;
  query?: string;
  body?: string;
  returns?: string; // what is inside `data` on success
  notes?: string;
}

const INVOICE_BODY =
  "{ number? (max 40, the next one is used if left out), issue: 'YYYY-MM-DD', due: 'YYYY-MM-DD', currency: 'NGN'|'USD', project? (max 300), clientId?: uuid | null, client?: { name, email, address }, items: { desc?, qty >= 0, rate >= 0 }[] (1-100), deposit? (>= 0), bank?: { holder, number, bank }, from?: { name, email, phone }, notes? (max 2000) }";

export const ENDPOINTS: EndpointDoc[] = [
  // ── Meta ──
  { group: "Meta", method: "GET", path: "/", access: "public", summary: "Basic check that the API is running.", returns: "{ root: true }" },
  { group: "Meta", method: "GET", path: "/health", access: "public", summary: "Health check for hosts and uptime monitors. 503 if the database is down.", returns: "{ status, database, uptimeSeconds, time }", notes: "Not rate limited." },
  { group: "Meta", method: "GET", path: "/api", access: "public", summary: "This document.", notes: "Public in development; needs sign-in in production." },

  // ── Auth ──
  { group: "Auth", method: "POST", path: "/auth/login", access: "public", summary: "Sign in.", body: "{ email, password (6-64 chars) }", returns: "{ user: { id, name, email, created_at }, accessToken }", notes: "Also sets the httpOnly refresh_token cookie. 5 attempts per minute per IP." },
  { group: "Auth", method: "POST", path: "/auth/register", access: "public", summary: "Create an account and sign in.", body: "{ name (max 120), email, password (8-64 chars) }", returns: "201 { user: { id, name, email, created_at }, accessToken }", notes: "Also sets the httpOnly refresh_token cookie and fills your profile with your name and email. 409 if the email is taken, 403 if ALLOW_REGISTRATION=false. 10 per hour per IP." },
  { group: "Auth", method: "POST", path: "/auth/refresh", access: "public", summary: "Swap the refresh cookie for a new access token.", returns: "{ accessToken }", notes: "Needs the refresh_token cookie. Each refresh token works once; reusing one signs out every session. 30 per minute per IP." },
  { group: "Auth", method: "POST", path: "/auth/logout", access: "public", summary: "Revoke the refresh token and clear the cookie.", returns: "null" },
  { group: "Auth", method: "GET", path: "/me", access: "auth", summary: "The signed-in user.", returns: "{ id, name, email, createdAt }" },

  // ── Profile ──
  { group: "Profile", method: "GET", path: "/profile", access: "auth", summary: "Your details, bank account and defaults.", returns: "{ profile: { from, bank, notes, currency, dueDays, nextSeq, nextNumber } }", notes: "The app copies these onto a new invoice." },
  { group: "Profile", method: "PUT", path: "/profile", access: "auth", summary: "Update your profile. Only what you send changes.", body: "{ from?: { name, email, phone }, bank?: { holder, number, bank }, notes?, currency?, dueDays? (0-365), nextSeq? (sets the counter) }", returns: "{ profile }" },

  // ── Clients ──
  { group: "Clients", method: "GET", path: "/clients", access: "auth", summary: "Saved clients, A to Z.", returns: "{ clients: { id, name, email, address }[] }" },
  { group: "Clients", method: "POST", path: "/clients", access: "auth", summary: "Save a client.", body: "{ name (max 200), email? (max 254), address? (max 500) }", returns: "201 { client }" },
  { group: "Clients", method: "PUT", path: "/clients/:id", access: "auth", summary: "Update a saved client.", body: "Any of the POST /clients fields", returns: "{ client }", notes: "Invoices already issued keep their own copy of the client details." },
  { group: "Clients", method: "DELETE", path: "/clients/:id", access: "auth", summary: "Delete a saved client.", returns: "{ id }", notes: "Invoices that used it are kept; only the link is cleared." },

  // ── Invoices ──
  { group: "Invoices", method: "GET", path: "/invoices", access: "auth", summary: "Invoices, newest first, without line items.", query: "status=DRAFT|SENT|PAID|VOID, client_id=uuid, q (searches number, client and project), page (default 1), per_page (1-100, default 20)", returns: "{ invoices: { id, number, status, issue, due, currency, project, clientName, subtotal, balance, createdAt }[], total, page, perPage }" },
  { group: "Invoices", method: "GET", path: "/invoices/next-number", access: "auth", summary: "The number a new invoice would get.", returns: "{ number }", notes: "Does not use the number up." },
  { group: "Invoices", method: "GET", path: "/invoices/:id", access: "auth", summary: "One invoice with its line items and totals.", returns: "{ invoice }", notes: "Same shape the Flutter app saves, plus id, status, paidAt, per-line amount, subtotal, depositApplied and balance." },
  { group: "Invoices", method: "POST", path: "/invoices", access: "auth", summary: "Create an invoice.", body: INVOICE_BODY, returns: "201 { invoice }", notes: "Using the suggested number moves the counter on. 409 if the number is taken." },
  { group: "Invoices", method: "PUT", path: "/invoices/:id", access: "auth", summary: "Replace an invoice.", body: `${INVOICE_BODY} (everything is replaced, line items included)`, returns: "{ invoice }", notes: "Leave number out to keep it. Status is changed by its own endpoint." },
  { group: "Invoices", method: "PATCH", path: "/invoices/:id/status", access: "auth", summary: "Set DRAFT, SENT, PAID or VOID.", body: "{ status }", returns: "{ invoice }", notes: "PAID stamps paidAt; any other status clears it." },
  { group: "Invoices", method: "DELETE", path: "/invoices/:id", access: "auth", summary: "Delete an invoice.", returns: "{ id }", notes: "The counter is not wound back." },
];

export const ERROR_STATUS = [
  { status: 400, code: ERROR_CODES.VALIDATION_ERROR, meaning: "Bad input. error.details lists each field." },
  { status: 401, code: ERROR_CODES.UNAUTHORIZED, meaning: "Missing, invalid or expired token." },
  { status: 403, code: ERROR_CODES.FORBIDDEN, meaning: "Not allowed." },
  { status: 404, code: ERROR_CODES.NOT_FOUND, meaning: "Nothing with that id." },
  { status: 409, code: ERROR_CODES.CONFLICT, meaning: "Conflicts with existing data, e.g. an invoice number already used." },
  { status: 422, code: ERROR_CODES.UNPROCESSABLE, meaning: "Understood but cannot be done." },
  { status: 429, code: ERROR_CODES.RATE_LIMITED, meaning: "Too many requests. Wait and try again." },
  { status: 500, code: ERROR_CODES.SERVER_ERROR, meaning: "Unexpected server error." },
];

/** Routes that are registered but missing from ENDPOINTS. Entries look like "GET /clients". */
export function undocumentedRoutes(registered: Iterable<string>): string[] {
  const documented = new Set(ENDPOINTS.map((e) => `${e.method} ${e.path}`));
  return [...registered].filter((r) => !documented.has(r));
}