// src/lib/jwt.ts

import jwt from "jsonwebtoken";
import { IncomingHttpHeaders } from "http";
import { ApiError } from "./error.lib.js";
import { Config } from "../plugins/env.js";

export interface JWTPayload {
  id: string;
}

export class JWT {
  static generateAccess(config: Config, payload: JWTPayload) {
    return jwt.sign(payload, config.ACCESS_SECRET, {
      expiresIn: config.ACCESS_EXPIRES_IN,
    });
  }

  static verifyAccess(
    config: Config,
    headers: IncomingHttpHeaders,
  ): JWTPayload {
    const authHeader = headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      throw ApiError.unauthorized("Invalid or missing token");
    }

    const token = authHeader.substring(7);
    if (!token) {
      throw ApiError.unauthorized("Invalid or missing token");
    }

    try {
      return jwt.verify(token, config.ACCESS_SECRET) as JWTPayload;
    } catch {
      throw ApiError.unauthorized("Invalid or missing token");
    }
  }

  static generateRefresh(
    config: Config,
    payload: { id: string; email: string },
  ) {
    return jwt.sign(payload, config.REFRESH_SECRET, {
      expiresIn: config.REFRESH_EXPIRES_IN,
    });
  }

  static verifyRefresh(
    config: Config,
    token: string,
  ): { id: string; email: string } {
    try {
      return jwt.verify(token, config.REFRESH_SECRET) as {
        id: string;
        email: string;
      };
    } catch {
      throw ApiError.unauthorized("Invalid or missing token");
    }
  }
}