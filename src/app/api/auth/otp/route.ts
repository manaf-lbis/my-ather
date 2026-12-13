import { NextRequest, NextResponse } from 'next/server';
import {
  extractCredentialsFromVerifyResponse,
  generateAtherOtp,
  verifyAtherOtp,
} from '@/lib/ather/endpoints';
import { SESSION_COOKIE_NAME, encryptSessionPayload } from '@/lib/ather/session';

export const preferredRegion = 'bom1';

export async function POST(request: NextRequest) {
  let body: {
    action?: 'generate' | 'verify';
    contactNo?: string;
    otp?: string;
    countryCode?: string;
    scooterId?: string;
  } = {};

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const contactNo = body.contactNo?.trim();
  const countryCode = body.countryCode?.trim() || 'IN';

  if (!contactNo) {
    return NextResponse.json({ error: 'Mobile number is required' }, { status: 400 });
  }

  if (body.action === 'generate') {
    const res = await generateAtherOtp(contactNo, countryCode);
    return NextResponse.json(
      {
        ok: res.ok,
        status: res.status,
        latencyMs: res.latencyMs,
        error: res.error,
        data: res.data,
      },
      { status: 200 }
    );
  }

  if (body.action === 'verify') {
    const otp = body.otp?.trim();
    if (!otp) {
      return NextResponse.json({ error: 'OTP is required' }, { status: 400 });
    }

    const res = await verifyAtherOtp(contactNo, otp, countryCode);
    if (!res.ok || !res.data) {
      return NextResponse.json(
        {
          ok: false,
          status: res.status,
          error: res.error || 'OTP verification failed',
          data: res.data,
        },
        { status: 200 }
      );
    }

    const extracted = await extractCredentialsFromVerifyResponse(res.data);
    const finalToken = extracted.token;
    const finalScooterId = body.scooterId?.trim() || extracted.scooterId || undefined;

    if (!finalToken) {
      return NextResponse.json(
        {
          ok: false,
          status: res.status,
          error:
            'OTP verified, but no auth token was found in the Ather response. Inspect raw response below or paste token in Settings.',
          data: res.data,
        },
        { status: 200 }
      );
    }

    const encrypted = encryptSessionPayload({
      bearerToken: finalToken,
      scooterId: finalScooterId,
      updatedAt: new Date().toISOString(),
    });

    const response = NextResponse.json({
      ok: true,
      status: res.status,
      latencyMs: res.latencyMs,
      scooterIdDiscovered: Boolean(finalScooterId),
      scooterId: finalScooterId || null,
      data: res.data,
      rawProfile: extracted.rawProfile ?? null,
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: encrypted,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  }

  return NextResponse.json({ error: 'Invalid action. Use generate or verify.' }, { status: 400 });
}
