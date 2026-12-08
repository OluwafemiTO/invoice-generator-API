import { root } from "./routes/meta/root.js";

import { JWT } from "./lib/JWT.js";
import { FastifyPluginAsync } from "fastify";
import { login } from "./routes/auth/login.js";
import { logout } from "./routes/auth/logout.js";
import { refresh } from "./routes/auth/refresh.js";
import { register } from "./routes/auth/register.js";
import { me } from "./routes/auth/me.js";

import { get_profile } from "./routes/profile/get-profile.js";
import { update_profile } from "./routes/profile/update-profile.js";

import { get_clients } from "./routes/clients/get-clients.js";
import { create_client } from "./routes/clients/create-client.js";
import { update_client } from "./routes/clients/update-client.js";
import { delete_client } from "./routes/clients/delete-client.js";

import { get_invoices } from "./routes/invoices/get-invoices.js";
import { get_next_number } from "./routes/invoices/get-next-number.js";
import { get_invoice } from "./routes/invoices/get-invoice.js";
import { create_invoice } from "./routes/invoices/create-invoice.js";
import { update_invoice } from "./routes/invoices/update-invoice.js";
import { update_invoice_status } from "./routes/invoices/update-invoice-status.js";
import { delete_invoice } from "./routes/invoices/delete-invoice.js";

import { undocumentedRoutes } from "./lib/api-docs.lib.js";
import { api_info, health } from "./routes/meta/api-info.js";

const routes: FastifyPluginAsync = async (fastify, opts): Promise<void> => {
  fastify.addHook("preValidation", async (request, reply) => {
    try {
      const payload = JWT.verifyAccess(fastify.config, request.headers);
      const childLogger = request.log.child({ userId: payload.id });
      request.log = childLogger;
      reply.log = childLogger;
    } catch {
      // not authenticated, just skip: the route guard will handle it
    }
  });

  // Warns on startup about routes missing from src/lib/api-docs.lib.ts
  const registered = new Set<string>();
  fastify.addHook("onRoute", (route) => {
    for (const method of [route.method].flat()) {
      if (method !== "HEAD" && method !== "OPTIONS") registered.add(`${method} ${route.url}`);
    }
  });
  fastify.addHook("onReady", async () => {
    const missing = undocumentedRoutes(registered);
    if (missing.length) fastify.log.warn({ missing }, "Routes missing from src/lib/api-docs.lib.ts");
  });

  fastify.get("/", root);

  fastify.get("/health", health);
  fastify.get("/api", api_info);

  // Auth
  fastify.post("/auth/login", login);
  fastify.post("/auth/logout", logout);
  fastify.post("/auth/refresh", refresh);
  fastify.post("/auth/register", register);
  fastify.get("/me", me);

  // Profile
  fastify.get("/profile", get_profile);
  fastify.put("/profile", update_profile);

  // Clients
  fastify.get("/clients", get_clients);
  fastify.post("/clients", create_client);
  fastify.put("/clients/:id", update_client);
  fastify.delete("/clients/:id", delete_client);

  // Invoices
  fastify.get("/invoices", get_invoices);
  fastify.get("/invoices/next-number", get_next_number);
  fastify.get("/invoices/:id", get_invoice);
  fastify.post("/invoices", create_invoice);
  fastify.put("/invoices/:id", update_invoice);
  fastify.patch("/invoices/:id/status", update_invoice_status);
  fastify.delete("/invoices/:id", delete_invoice);
};

export default routes;