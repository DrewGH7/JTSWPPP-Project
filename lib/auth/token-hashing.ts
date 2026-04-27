import { createHmac, timingSafeEqual } from 'crypto';

// Reuses the JWT secret as the keyed HMAC secret so refresh-token hashes cannot be reversed from the database.
function getTokenHashSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set. Add it to .env.local');
  }
  return secret;
}

// Produces the keyed digest used for refresh-token storage and later constant-time comparison.
function toRefreshTokenDigest(token: string): Buffer {
  return createHmac('sha256', getTokenHashSecret()).update(token).digest();
}

export function hashRefreshToken(token: string): string {
  // Refresh tokens remain bearer credentials, so the database stores only a keyed digest.
  return toRefreshTokenDigest(token).toString('hex');
}

// Compares a presented refresh token with the stored digest without leaking useful timing information.
export function verifyRefreshTokenHash(token: string, storedHash: string): boolean {
  try {
    const presentedDigest = Uint8Array.from(toRefreshTokenDigest(token));
    const storedDigest = Uint8Array.from(Buffer.from(storedHash, 'hex'));

    if (presentedDigest.length !== storedDigest.length) {
      return false;
    }

    // timingSafeEqual avoids leaking comparison information for attacker-controlled tokens.
    return timingSafeEqual(presentedDigest, storedDigest);
  } catch {
    return false;
  }
}
