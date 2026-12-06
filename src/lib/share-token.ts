import { createHmac, timingSafeEqual } from "node:crypto";

const VALIDITY_SECONDS = 7 * 24 * 60 * 60;

function sign(payload: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;

  if (!secret) {
    throw new Error("Authentication secret is missing");
  }

  return createHmac("sha256", secret)
    .update(`contractor-share:v1:${payload}`)
    .digest("base64url");
}

export function createShareToken(
  inspectionId: string
): string {
  const expires =
    Math.floor(Date.now() / 1000) + VALIDITY_SECONDS;

  const payload = `${inspectionId}.${expires}`;

  return `${payload}.${sign(payload)}`;
}

export function verifyShareToken(
  token: string
): string | null {
  const parts = token.split(".");

  if (parts.length !== 3) return null;

  const [inspectionId, expires, signature] = parts;

  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(inspectionId)) {
    return null;
  }

  if (!/^\d{1,12}$/.test(expires)) return null;
  if (!/^[a-zA-Z0-9_-]{43}$/.test(signature)) return null;

  const expiry = Number(expires);

  if (
    !Number.isSafeInteger(expiry) ||
    expiry <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  const expected = sign(`${inspectionId}.${expires}`);

  if (
    !timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected)
    )
  ) {
    return null;
  }

  return inspectionId;
}
