import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

export const API_KEY_HEADER = "x-api-key";

/** SHA-256 digest of a UTF-8 string. */
function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Constant-time comparison of two keys of any length. Hashing both first gives
 * equal-length buffers, so timingSafeEqual never throws and the key's length isn't leaked.
 */
export function apiKeysMatch(provided: string, expected: string): boolean {
  return timingSafeEqual(sha256(provided), sha256(expected));
}

/** Rejects requests whose x-api-key header is missing or wrong with 401. */
export function requireApiKey(expectedKey: string): RequestHandler {
  if (expectedKey.length === 0) {
    throw new Error("requireApiKey: expected key must not be empty");
  }
  return (req, res, next) => {
    const provided = req.get(API_KEY_HEADER);
    if (provided === undefined || !apiKeysMatch(provided, expectedKey)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  };
}
