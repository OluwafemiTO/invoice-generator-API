// src/lib/cookies.lib.ts

import ms from "ms";
import { Config } from "../plugins/env.js";

const isProd = process.env.NODE_ENV === "production";

export const REFRESH_COOKIE = "refresh_token";

export function refreshCookieOptions(config: Config) {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax" as const,
    maxAge: ms(config.REFRESH_EXPIRES_IN),
  };
}

