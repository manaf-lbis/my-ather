import { NextRequest, NextResponse } from 'next/server';
import {
  ATHER_ENDPOINT_REGISTRY,
  fetchAtherRaw,
  getChargingHistory,
  getLiveTelemetry,
  getRideHistory,
  getVehicleProfile,
  resolveEndpointUrl,
  sendVehicleCommand,
} from '@/lib/ather/endpoints';
import { resolveAtherAuth } from '@/lib/ather/session';
import { recordTelemetrySnapshot } from '@/lib/ather/snapshots';
import type { VehicleCommandType } from '@/types/ather';

export const preferredRegion = 'bom1';

type RouteParams = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, context: RouteParams) {
  const { path: segments } = await context.params;
  const subPath = segments.join('/');
  const auth = await resolveAtherAuth();

  if (subPath === 'profile') {
    const result = await getVehicleProfile(auth);
    return NextResponse.json(result, { status: 200 });
  }

  if (subPath === 'telemetry') {
    const result = await getLiveTelemetry(auth);
    const snapStats = result.telemetry
      ? await recordTelemetrySnapshot(result.telemetry)
      : { inserted: false, totalSnapshots: 0, dedupedCount: 0 };
    return NextResponse.json({ ...result, snapshotStats: snapStats }, { status: 200 });
  }

  if (subPath === 'rides') {
    const result = await getRideHistory(auth);
    return NextResponse.json(result, { status: 200 });
  }

  if (subPath === 'charging') {
    const result = await getChargingHistory(auth);
    return NextResponse.json(result, { status: 200 });
  }

  // Raw Inspector proxy: /api/ather/raw?endpointId=... OR ?base=telemetry&path=/...
  if (subPath === 'raw') {
    const sp = request.nextUrl.searchParams;
    const endpointId = sp.get('endpointId');
    const baseParam = (sp.get('base') || 'telemetry') as 'rest' | 'telemetry' | 'firebase';
    const customPath = sp.get('path') || '';

    const scooterId = auth.scooterId || '';
    let targetUrl: string;

    if (endpointId && ATHER_ENDPOINT_REGISTRY[endpointId]) {
      const def = ATHER_ENDPOINT_REGISTRY[endpointId];
      targetUrl = resolveEndpointUrl(def.base, def.pathTemplate, scooterId, auth.bearerToken);
    } else if (customPath) {
      targetUrl = resolveEndpointUrl(baseParam, customPath, scooterId, auth.bearerToken);
    } else {
      return NextResponse.json({ error: 'Missing endpointId or path parameter' }, { status: 400 });
    }

    if (!auth.bearerToken) {
      return NextResponse.json({
        ok: false,
        status: 401,
        latencyMs: 0,
        url: targetUrl,
        error: 'Not authenticated. Sign in with your Ather mobile number and OTP first.',
        data: null,
      });
    }

    const rawRes = await fetchAtherRaw(targetUrl, auth, { method: 'GET' });
    return NextResponse.json(rawRes, { status: 200 });
  }

  const scooterId = auth.scooterId || '';
  const query = request.nextUrl.search;
  const targetUrl = resolveEndpointUrl('telemetry', `/${subPath}${query}`, scooterId, auth.bearerToken);

  if (!auth.bearerToken) {
    return NextResponse.json(
      {
        ok: false,
        status: 401,
        latencyMs: 0,
        url: targetUrl,
        error: 'Not authenticated. Sign in with your Ather mobile number and OTP.',
      },
      { status: 200 }
    );
  }

  const rawRes = await fetchAtherRaw(targetUrl, auth, { method: 'GET' });
  return NextResponse.json(rawRes, { status: 200 });
}

export async function POST(request: NextRequest, context: RouteParams) {
  const { path: segments } = await context.params;
  const subPath = segments.join('/');
  const auth = await resolveAtherAuth();

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  if (subPath === 'command') {
    const command = String(body.command || '') as VehicleCommandType;
    if (!['stop_charging', 'ping_vehicle', 'shutdown'].includes(command)) {
      return NextResponse.json({ error: `Unsupported command: ${command}` }, { status: 400 });
    }
    const result = await sendVehicleCommand(auth, command);
    return NextResponse.json(result, { status: 200 });
  }

  if (subPath === 'raw') {
    const endpointId = typeof body.endpointId === 'string' ? body.endpointId : '';
    const baseParam = (body.base || 'rest') as 'rest' | 'telemetry' | 'firebase';
    const customPath = typeof body.path === 'string' ? body.path : '';
    const payload = body.payload;

    const scooterId = auth.scooterId || '';
    let targetUrl: string;

    if (endpointId && ATHER_ENDPOINT_REGISTRY[endpointId]) {
      const def = ATHER_ENDPOINT_REGISTRY[endpointId];
      targetUrl = resolveEndpointUrl(def.base, def.pathTemplate, scooterId, auth.bearerToken);
    } else if (customPath) {
      targetUrl = resolveEndpointUrl(baseParam, customPath, scooterId, auth.bearerToken);
    } else {
      return NextResponse.json({ error: 'Missing endpointId or path' }, { status: 400 });
    }

    if (!auth.bearerToken) {
      return NextResponse.json({
        ok: false,
        status: 401,
        latencyMs: 0,
        url: targetUrl,
        error: 'Not authenticated. Sign in with your Ather mobile number and OTP first.',
        data: null,
      });
    }

    const rawRes = await fetchAtherRaw(targetUrl, auth, { method: 'POST', body: payload });
    return NextResponse.json(rawRes, { status: 200 });
  }

  const scooterId = auth.scooterId || '';
  const targetUrl = resolveEndpointUrl('rest', `/${subPath}`, scooterId, auth.bearerToken);
  if (!auth.bearerToken) {
    return NextResponse.json(
      { ok: false, status: 401, error: 'Not authenticated' },
      { status: 200 }
    );
  }
  const rawRes = await fetchAtherRaw(targetUrl, auth, { method: 'POST', body });
  return NextResponse.json(rawRes, { status: 200 });
}
