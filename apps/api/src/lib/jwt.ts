import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const ISSUER = 'lock-in';
const AUDIENCE = 'lock-in-web';

export interface AccessClaims {
  sub: string;
}

export function signAccessToken(userId: string): string {
  return jwt.sign({}, env().JWT_ACCESS_SECRET, {
    subject: userId,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: 'HS256',
    expiresIn: env().ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });
}

/** Returns the user id and when the token was issued (ms), or null when it is expired or forged. */
export function verifyAccessToken(token: string): { userId: string; issuedAt: number } | null {
  try {
    const payload = jwt.verify(token, env().JWT_ACCESS_SECRET, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256'],
    });
    return typeof payload === 'object' && typeof payload.sub === 'string' && typeof payload.iat === 'number'
      ? { userId: payload.sub, issuedAt: payload.iat * 1000 }
      : null;
  } catch {
    return null;
  }
}
