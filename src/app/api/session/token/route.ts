import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  encryptSessionPayload,
  resolveAtherAuth,
} from '@/lib/ather/session';

function maskId(id: string | null): string | null {
  if (!id) return null;
  if (id.length <= 4) return '****';
  return `${id.slice(0, 3)}***${id.slice(-3)}`;
}

export async function GET() {
  const auth = await resolveAtherAuth();
  return NextResponse.json({
    configured: Boolean(auth.bearerToken && auth.scooterId),
    hasEnvToken: auth.hasEnvToken,
    hasSessionOverride: auth.hasSessionOverride,
    scooterIdMasked: maskId(auth.scooterId),
  });
}

export async function POST(request: NextRequest) {
  let body: { bearerToken?: string; scooterId?: string } = {};
  try {
    body = (await request.json()) as { bearerToken?: string; scooterId?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const bearerToken = body.bearerToken?.trim();
  const scooterId = body.scooterId?.trim();

  if (!bearerToken) {
    return NextResponse.json({ error: 'bearerToken is required' }, { status: 400 });
  }

  const encrypted = encryptSessionPayload({
    bearerToken,
    scooterId,
    updatedAt: new Date().toISOString(),
  });

  const response = NextResponse.json({
    ok: true,
    hasSessionOverride: true,
    scooterIdMasked: maskId(scooterId || process.env.ATHER_SCOOTER_ID || null),
  });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: encrypted,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true, hasSessionOverride: false });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
