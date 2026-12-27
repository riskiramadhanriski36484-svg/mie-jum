import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import crypto from 'node:crypto';

interface AdminTokenPayload {
  username: string;
  exp: number;
}

function getAdminSecret(): string {
  return process.env.ADMIN_TOKEN_SECRET?.trim() || 'mie-jum-admin-secret-key';
}

export function getAdminCredentials() {
  return {
    username: process.env.ADMIN_USERNAME?.trim() || 'admin',
    email: process.env.ADMIN_EMAIL?.trim() || 'admin@miejum.com',
    password: process.env.ADMIN_PASSWORD?.trim() || 'miejum123',
  };
}

export function signAdminToken(username: string): string {
  const payload: AdminTokenPayload = {
    username,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', getAdminSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', getAdminSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as AdminTokenPayload;
    if (!parsed.username || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers?: Record<string, string | string[] | undefined>;
    }>();
    const rawAuth = req.headers?.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Login admin diperlukan');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifyAdminToken(token);
    if (!payload) {
      throw new UnauthorizedException(
        'Sesi admin tidak valid atau sudah kedaluwarsa',
      );
    }
    return true;
  }
}
