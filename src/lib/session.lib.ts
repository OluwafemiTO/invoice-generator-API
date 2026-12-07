// src/lib/session.lib.ts

import { createHash, randomBytes } from "node:crypto";
import ms from "ms";
import { PrismaClient } from "../generated/prisma/client.js";
import { Config } from "../plugins/env.js";

export class SessionLib {
  /** SHA-256 is enough here: the token is random, so it can't be guessed from its hash. */
  static hash(raw: string) {
    return createHash("sha256").update(raw).digest("hex");
  }

  /** Creates a refresh token. Returns the raw value: the only time it exists on the server. */
  static async create(prisma: PrismaClient, config: Config, userId: string) {
    const raw = randomBytes(32).toString("base64url");

    await prisma.session.create({
      data: {
        tokenHash: this.hash(raw),
        expiresAt: new Date(Date.now() + ms(config.REFRESH_EXPIRES_IN)),
        user: { connect: { id: userId } },
      },
    });

    return raw;
  }

  static findByToken(prisma: PrismaClient, raw: string) {
    return prisma.session.findUnique({
      where: { tokenHash: this.hash(raw) },
      include: { user: true },
    });
  }

  /**
   * Marks a token as used. Only one caller can flip `revoked` from false to
   * true, so returns false if someone else got there first.
   */
  static async revoke(prisma: PrismaClient, id: string) {
    const { count } = await prisma.session.updateMany({
      where: { id, revoked: false },
      data: { revoked: true },
    });
    return count === 1;
  }

  static async revokeByToken(prisma: PrismaClient, raw: string) {
    await prisma.session.updateMany({
      where: { tokenHash: this.hash(raw) },
      data: { revoked: true },
    });
  }

  /** Signs the user out everywhere. */
  static async revokeAllForUser(prisma: PrismaClient, userId: string) {
    await prisma.session.updateMany({
      where: { userId },
      data: { revoked: true },
    });
  }

  /** Housekeeping: rows past their expiry can never be used again. */
  static async deleteExpired(prisma: PrismaClient) {
    await prisma.session.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }
}
