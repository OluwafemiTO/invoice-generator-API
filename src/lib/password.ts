import { randomBytes } from "crypto";
import argon2 from "argon2";

class Password {
  static generateRandomPassword() {
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    const bytes = randomBytes(12);
    return Array.from(bytes)
      .map((b) => chars[b % chars.length])
      .join("");
  }

  static async hash(password: string): Promise<string> {
    return argon2.hash(password);
  }

  static async verify(hash: string, password: string) {
    return await argon2.verify(hash, password);
  }
}

export default Password;
