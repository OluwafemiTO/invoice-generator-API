// src/guards/requireAuth.ts

import fp from "fastify-plugin";
import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/error.lib.js";
import { JWT } from "../lib/JWT.js";

export type AuthenticatedUser = Prisma.UsersGetPayload<{
  select: { id: true; email: true };
}>;

export default fp(
  async (fastify) => {
    fastify.decorateRequest("_user", null);

    fastify.decorateRequest("requireAuth", async function () {
      if (this._user) return this._user;

      const { id } = JWT.verifyAccess(this.server.config, this.headers);

      const user = await this.server.prisma.users.findUnique({
        where: { id },
        select: { id: true, email: true },
      });

      if (!user) throw ApiError.unauthorized("Invalid or missing token");

      this._user = user;
      return user;
    });
  },
  { name: "require-auth", dependencies: ["cookie"] },
);

declare module "fastify" {
  interface FastifyRequest {
    _user: null | AuthenticatedUser;
    requireAuth(): Promise<AuthenticatedUser>;
  }
}