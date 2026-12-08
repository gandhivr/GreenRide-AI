import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface TokenPayload {
  userId: string;
  role: string;
  adminRole?: string;
  mfaVerified?: boolean;
  isMfaPending?: boolean;
  tokenVersion?: number;
  iat?: number;
  exp?: number;
}

export interface MfaSessionPayload {
  userId: string;
  email: string;
  isMfaPending: true;
  /** Bound to the account's tokenVersion: suspending or resetting the admin voids it. */
  tokenVersion?: number;
}

export const generateMfaSessionToken = (payload: { userId: string; email: string; tokenVersion?: number }): string => {
  return jwt.sign({ ...payload, isMfaPending: true }, env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
};

export const verifyMfaSessionToken = (token: string): MfaSessionPayload => {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as any;
  if (!decoded || !decoded.isMfaPending || !decoded.userId) {
    throw new Error('Invalid MFA session token');
  }
  return decoded as MfaSessionPayload;
};

export const generateAccessToken = (payload: TokenPayload): string => {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRATION as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
};

export const generateRefreshToken = (payload: TokenPayload): string => {
  const options: SignOptions = {
    expiresIn: env.JWT_REFRESH_EXPIRATION as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, options);
};

export const verifyAccessToken = (token: string): TokenPayload => {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as TokenPayload;
};

export const verifyRefreshToken = (token: string): TokenPayload => {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;
};
