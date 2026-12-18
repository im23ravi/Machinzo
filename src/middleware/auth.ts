import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

const OWNER_EMAIL = (process.env['ADMIN_EMAIL'] || 'ravi02552@gmail.com').toLowerCase();

// Ephemeral HMAC key for in-memory admin passcode sessions (process.env fallback)
const ADMIN_TOKEN_SECRET = process.env['ADMIN_TOKEN_SECRET'] || crypto.randomBytes(32).toString('hex');

export interface AuthenticatedContext {
  uid: string;
  email: string;
  dbUserId: number;
  role: string;
  permissions: string[];
  isAdminSession?: boolean;
}

export interface AuthRequest extends Request {
  authCtx?: AuthenticatedContext;
}

export function createAdminSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      role: 'admin',
      exp: Date.now() + 1000 * 60 * 60 * 8,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  return `mcz_adm_${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string): { email: string; role: string } | null {
  if (!token.startsWith('mcz_adm_')) return null;
  const raw = token.slice('mcz_adm_'.length);
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email: string;
      role: string;
      exp: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return { email: parsed.email, role: parsed.role };
  } catch {
    return null;
  }
}

export async function getOrCreateDbUser(uid: string, email: string, fullName = '') {
  const normalizedEmail = email.toLowerCase();
  const isOwner = normalizedEmail === OWNER_EMAIL;
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      if (isOwner && current.role !== 'admin') {
        const updated = await db
          .update(users)
          .set({ role: 'admin', email: normalizedEmail, updatedAt: new Date() })
          .where(eq(users.id, current.id))
          .returning();
        return updated[0];
      }
      return current;
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName: fullName || normalizedEmail.split('@')[0] || 'Customer',
        role: isOwner ? 'admin' : 'customer',
        permissions: isOwner ? ['all'] : [],
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          updatedAt: new Date(),
        },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

async function resolveAuthFromRequest(req: Request): Promise<AuthenticatedContext | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  const adminSession = verifyAdminSessionToken(token);
  if (adminSession) {
    return {
      uid: 'admin_passcode_session',
      email: adminSession.email,
      dbUserId: 0,
      role: 'admin',
      permissions: ['all'],
      isAdminSession: true,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';
    const dbUser = await getOrCreateDbUser(decoded.uid, email, decoded.name || '');
    return {
      uid: decoded.uid,
      email: dbUser.email,
      dbUserId: dbUser.id,
      role: dbUser.role,
      permissions: dbUser.permissions,
    };
  } catch (error) {
    console.error('Token verification failed:', error);
    return null;
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  req.authCtx = (await resolveAuthFromRequest(req)) ?? undefined;
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const ctx = await resolveAuthFromRequest(req);
  if (!ctx) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authCtx = ctx;
  next();
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const ctx = await resolveAuthFromRequest(req);
  if (!ctx) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (!['admin', 'manager', 'staff'].includes(ctx.role)) {
    res.status(403).json({ error: 'Forbidden: Admin or staff privileges required.' });
    return;
  }
  req.authCtx = ctx;
  next();
};
