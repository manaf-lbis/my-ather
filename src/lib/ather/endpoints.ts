import type {
  ChargingSession,
  ChargingStatus,
  EndpointDefinition,
  LiveTelemetry,
  RideMode,
  RideRecord,
  VehicleCommandType,
  VehicleProfile,
} from '@/types/ather';

/**
 * Centralized Ather Cloud Base URLs & Endpoint Registry.
 * Uses Ather's genuine Cerberus & Firebase IoT endpoints.
 */
export const ATHER_BASE_URLS = {
  auth: 'https://cerberus.ather.io/auth/v2',
  rest: process.env.ATHER_REST_BASE_URL || 'https://cerberus.ather.io/api/v1',
  telemetry: process.env.ATHER_TELEMETRY_BASE_URL || 'https://cerberus.ather.io/api/v1',
  firebase: process.env.ATHER_FIREBASE_RTDB_URL || 'https://ather-iot-prod.firebaseio.com',
  websocket: process.env.ATHER_WS_URL || 'wss://ws.atherenergy.com/telemetry',
} as const;

export const ATHER_ENDPOINT_REGISTRY: Record<string, EndpointDefinition> = {
  userProfile: {
    id: 'userProfile',
    label: 'User Profile & Linked Scooters',
    method: 'GET',
    base: 'rest',
    pathTemplate: '/user/profile',
    description: 'Fetches authenticated Ather user profile and linked scooter IDs.',
  },
  vehicleProfile: {
    id: 'vehicleProfile',
    label: 'Vehicle Profile & Connect Status',
    method: 'GET',
    base: 'rest',
    pathTemplate: '/scooters/{scooterId}',
    description: 'Fetches VIN, model (e.g. Ather Rizta / 450X), firmware, and Connect status.',
  },
  firebaseLive: {
    id: 'firebaseLive',
    label: 'Firebase RTDB Live Telemetry',
    method: 'GET',
    base: 'firebase',
    pathTemplate: '/scooters/{scooterId}.json?auth={token}',
    description: 'Live SoC, charging state, odometer, and mode range from Ather Firebase RTDB.',
  },
  liveTelemetry: {
    id: 'liveTelemetry',
    label: 'Cerberus Live Scooter Telemetry',
    method: 'GET',
    base: 'telemetry',
    pathTemplate: '/scooters/{scooterId}/telemetry',
    description: 'Fetches live SoC, charging status, ETA, odometer, and per-mode range.',
  },
  rideHistory: {
    id: 'rideHistory',
    label: 'Ride History & Trip Logs',
    method: 'GET',
    base: 'telemetry',
    pathTemplate: '/rides?scooterid={scooterId}',
    description: 'Fetches historical trip logs with distance, speed, Wh/km efficiency, and energy.',
  },
  chargingHistory: {
    id: 'chargingHistory',
    label: 'Charging Sessions History',
    method: 'GET',
    base: 'telemetry',
    pathTemplate: '/scooters/{scooterId}/charging-sessions',
    description: 'Fetches observed charging sessions, start/end SoC, duration, and charger type.',
  },
  commandStopCharging: {
    id: 'commandStopCharging',
    label: 'Command: Stop Charging',
    method: 'POST',
    base: 'rest',
    pathTemplate: '/scooters/{scooterId}/commands',
    description: 'Sends remote stop_charging command to the scooter.',
    sampleBody: { command: 'stop_charging' },
  },
  commandPingVehicle: {
    id: 'commandPingVehicle',
    label: 'Command: Ping / Locate Scooter',
    method: 'POST',
    base: 'rest',
    pathTemplate: '/scooters/{scooterId}/commands',
    description: 'Flashes indicators / honks to locate the parked scooter.',
    sampleBody: { command: 'ping_vehicle' },
  },
  commandShutdown: {
    id: 'commandShutdown',
    label: 'Command: Remote Shutdown',
    method: 'POST',
    base: 'rest',
    pathTemplate: '/scooters/{scooterId}/commands',
    description: 'Initiates remote scooter shutdown when parked.',
    sampleBody: { command: 'shutdown' },
  },
};

export interface AtherAuthContext {
  bearerToken: string | null;
  scooterId: string | null;
}

export function resolveEndpointUrl(
  base: 'rest' | 'telemetry' | 'firebase',
  pathTemplate: string,
  scooterId: string,
  token?: string | null
): string {
  const baseUrl = ATHER_BASE_URLS[base].replace(/\/+$/, '');
  const cleanPath = pathTemplate
    .replace(/\{scooterId\}/g, encodeURIComponent(scooterId))
    .replace(/\{vin\}/g, encodeURIComponent(scooterId))
    .replace(/\{token\}/g, encodeURIComponent(token || ''));
  return `${baseUrl}${cleanPath.startsWith('/') ? '' : '/'}${cleanPath}`;
}

export interface RawAtherResponse<T = unknown> {
  ok: boolean;
  status: number;
  latencyMs: number;
  url: string;
  data: T;
  error?: string;
}

export async function fetchAtherRaw<T = unknown>(
  url: string,
  auth: AtherAuthContext,
  options: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number } = {}
): Promise<RawAtherResponse<T>> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 12000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Accept-Charset': 'UTF-8',
      'User-Agent': 'Ktor client',
      Source: process.env.ATHER_APP_SOURCE || 'ATHER_APP/13.6.0',
    };
    if (auth.bearerToken) {
      headers['Authorization'] = auth.bearerToken.startsWith('Bearer ')
        ? auth.bearerToken
        : `Bearer ${auth.bearerToken}`;
    }
    if (options.method === 'POST') {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.method === 'POST' && options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });

    const latencyMs = Date.now() - started;
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { rawText: text };
    }

    return {
      ok: res.ok,
      status: res.status,
      latencyMs,
      url: url.replace(/auth=[^&]+/, 'auth=***'),
      data: parsed as T,
      error: res.ok ? undefined : `HTTP ${res.status} ${res.statusText}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    return {
      ok: false,
      status: 502,
      latencyMs,
      url: url.replace(/auth=[^&]+/, 'auth=***'),
      data: null as T,
      error: err instanceof Error ? err.message : 'Network error calling Ather API',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Genuine Ather Cerberus OTP Auth: Step 1 - Generate Login OTP
 */
export async function generateAtherOtp(
  contactNo: string,
  countryCode = 'IN'
): Promise<RawAtherResponse<Record<string, unknown>>> {
  const url = `${ATHER_BASE_URLS.auth}/generate-login-otp`;
  return fetchAtherRaw<Record<string, unknown>>(
    url,
    { bearerToken: null, scooterId: null },
    {
      method: 'POST',
      body: {
        email: '',
        contact_no: contactNo.trim(),
        country_code: countryCode,
      },
    }
  );
}

/**
 * Genuine Ather Cerberus OTP Auth: Step 2 - Verify Login OTP
 */
export async function verifyAtherOtp(
  contactNo: string,
  userOtp: string,
  countryCode = 'IN'
): Promise<RawAtherResponse<Record<string, unknown>>> {
  const url = `${ATHER_BASE_URLS.auth}/verify-login-otp`;
  return fetchAtherRaw<Record<string, unknown>>(
    url,
    { bearerToken: null, scooterId: null },
    {
      method: 'POST',
      body: {
        email: '',
        contact_no: contactNo.trim(),
        userOtp: userOtp.trim(),
        is_mobile_login: 'true',
        country_code: countryCode,
      },
    }
  );
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' ? (val as Record<string, unknown>) : {};
}

function asNum(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.length > 0 ? val : fallback;
}

/**
 * Extracts auth token and scooterId from Cerberus verify-login-otp payload
 * and/or follow-up /user/profile call.
 */
export async function extractCredentialsFromVerifyResponse(
  raw: Record<string, unknown>
): Promise<{ token: string | null; scooterId: string | null; rawProfile?: unknown }> {
  const d = asRecord(raw.data ?? raw);
  const token =
    asStr(d.token) ||
    asStr(d.access_token) ||
    asStr(d.idToken) ||
    asStr(d.jwt) ||
    asStr(raw.token) ||
    null;

  let scooterId =
    asStr(d.scooterId) ||
    asStr(d.scooter_id) ||
    asStr(d.vin) ||
    null;

  if (!scooterId && Array.isArray(d.scooters) && d.scooters.length > 0) {
    const first = asRecord(d.scooters[0]);
    scooterId = asStr(first.id ?? first.scooterId ?? first.scooter_id ?? first.vin) || null;
  }

  let rawProfile: unknown = undefined;
  if (token && !scooterId) {
    const profRes = await fetchAtherRaw<Record<string, unknown>>(
      `${ATHER_BASE_URLS.rest}/user/profile`,
      { bearerToken: token, scooterId: null }
    );
    rawProfile = profRes.data;
    if (profRes.ok && profRes.data) {
      const pd = asRecord(profRes.data.data ?? profRes.data);
      scooterId =
        asStr(pd.scooterId) ||
        asStr(pd.scooter_id) ||
        asStr(pd.defaultScooterId) ||
        null;
      if (!scooterId && Array.isArray(pd.scooters) && pd.scooters.length > 0) {
        const first = asRecord(pd.scooters[0]);
        scooterId = asStr(first.id ?? first.scooterId ?? first.scooter_id ?? first.vin) || null;
      }
    }
  }

  return { token, scooterId, rawProfile };
}

function normalizeChargingStatus(raw: unknown): ChargingStatus {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('charg')) return 'charging';
  if (s.includes('idle') || s.includes('connected') || s.includes('park')) return 'idle';
  return 'disconnected';
}

function normalizeRideMode(raw: unknown): RideMode {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('smart')) return 'SmartEco';
  if (s.includes('zip')) return 'Zip';
  if (s.includes('eco')) return 'Eco';
  if (s.includes('warp')) return 'Warp';
  if (s.includes('sport')) return 'Sport';
  return 'Ride';
}

/**
 * 1. getVehicleProfile() — Live Ather API only (no mock data)
 */
export async function getVehicleProfile(
  auth: AtherAuthContext
): Promise<{
  authenticated: boolean;
  profile: VehicleProfile | null;
  status: number;
  error?: string;
}> {
  if (!auth.bearerToken || !auth.scooterId) {
    return {
      authenticated: false,
      profile: null,
      status: 401,
      error: 'Not logged in. Sign in with your Ather mobile number and OTP.',
    };
  }

  const def = ATHER_ENDPOINT_REGISTRY.vehicleProfile;
  const url = resolveEndpointUrl(def.base, def.pathTemplate, auth.scooterId);
  const res = await fetchAtherRaw<Record<string, unknown>>(url, auth);

  if (!res.ok || !res.data) {
    return {
      authenticated: true,
      profile: null,
      status: res.status,
      error: res.error || `Failed to fetch vehicle profile (HTTP ${res.status})`,
    };
  }

  const d = asRecord(res.data.data ?? res.data);
  const profile: VehicleProfile = {
    vin: asStr(d.vin ?? d.chassisNumber ?? d.chassis_no, auth.scooterId),
    scooterId: asStr(d.scooterId ?? d.scooter_id ?? d.id, auth.scooterId),
    model: asStr(d.model ?? d.vehicleModel ?? d.model_name, 'Ather Rizta'),
    firmwareVersion: asStr(d.firmwareVersion ?? d.osVersion ?? d.firmware, 'Unknown'),
    connectStatus:
      String(d.connectStatus ?? d.subscriptionStatus ?? '').toLowerCase() === 'active'
        ? 'active'
        : 'unknown',
    batteryCapacityKwh: asNum(d.batteryCapacityKwh ?? d.packCapacity, 2.9),
    registrationNumber: asStr(d.registrationNumber ?? d.regNo ?? d.reg_no, undefined),
    color: asStr(d.color, undefined),
  };

  return { authenticated: true, profile, status: res.status };
}

/**
 * 2. getLiveTelemetry() — Live Ather API only (tries Cerberus telemetry, then Firebase RTDB)
 */
export async function getLiveTelemetry(
  auth: AtherAuthContext
): Promise<{
  authenticated: boolean;
  telemetry: LiveTelemetry | null;
  status: number;
  error?: string;
}> {
  if (!auth.bearerToken || !auth.scooterId) {
    return {
      authenticated: false,
      telemetry: null,
      status: 401,
      error: 'Not logged in. Sign in with your Ather mobile number and OTP.',
    };
  }

  const def = ATHER_ENDPOINT_REGISTRY.liveTelemetry;
  const url = resolveEndpointUrl(def.base, def.pathTemplate, auth.scooterId);
  let res = await fetchAtherRaw<Record<string, unknown>>(url, auth);

  // Fallback to Firebase RTDB node if Cerberus telemetry path returns 404
  if (!res.ok) {
    const fbDef = ATHER_ENDPOINT_REGISTRY.firebaseLive;
    const fbUrl = resolveEndpointUrl(fbDef.base, fbDef.pathTemplate, auth.scooterId, auth.bearerToken);
    const fbRes = await fetchAtherRaw<Record<string, unknown>>(fbUrl, auth);
    if (fbRes.ok && fbRes.data) {
      res = fbRes;
    }
  }

  if (!res.ok || !res.data) {
    return {
      authenticated: true,
      telemetry: null,
      status: res.status,
      error: res.error || `Failed to fetch live telemetry (HTTP ${res.status})`,
    };
  }

  const d = asRecord(res.data.data ?? res.data);
  const battery = asRecord(d.battery ?? d);
  const ranges = asRecord(d.projectedRange ?? d.rangeByMode ?? d.modes ?? d.range);

  const soc = asNum(battery.soc ?? d.stateOfCharge ?? d.batteryPercentage ?? d.displaySoc, 0);
  const baseRange = asNum(d.rangeKm ?? d.estimatedRange ?? d.range, 0);

  const telemetry: LiveTelemetry = {
    soc,
    chargingStatus: normalizeChargingStatus(d.chargingStatus ?? d.chargeState ?? d.charging_status),
    estimatedTimeToFullMinutes:
      d.estimatedTimeToFullMinutes != null || d.timeToFull != null || d.eta != null
        ? asNum(d.estimatedTimeToFullMinutes ?? d.timeToFull ?? d.eta, 0)
        : null,
    odometerKm: asNum(d.odometerKm ?? d.odometer ?? d.totalDistance ?? d.odo, 0),
    projectedRangeByMode: {
      SmartEco: asNum(ranges.SmartEco ?? ranges.smartEco, baseRange),
      Zip: asNum(ranges.Zip ?? ranges.zip, Math.round(baseRange * 0.85)),
      Eco: asNum(ranges.Eco ?? ranges.eco, Math.round(baseRange * 0.92)),
      Ride: asNum(ranges.Ride ?? ranges.ride, Math.round(baseRange * 0.85)),
      Sport: asNum(ranges.Sport ?? ranges.sport, Math.round(baseRange * 0.75)),
      Warp: asNum(ranges.Warp ?? ranges.warp, Math.round(baseRange * 0.65)),
    },
    activeMode: normalizeRideMode(d.activeMode ?? d.rideMode ?? d.mode),
    speedKmh: asNum(d.speedKmh ?? d.speed, 0),
    isParked: Boolean(d.isParked ?? asNum(d.speedKmh ?? d.speed, 0) === 0),
    chargerPowerW: d.chargerPowerW != null ? asNum(d.chargerPowerW) : undefined,
    lastSyncedAt: asStr(
      d.lastSyncedAt ?? d.timestamp ?? d.updatedAt ?? d.last_synced,
      new Date().toISOString()
    ),
    fetchedAt: new Date().toISOString(),
  };

  return { authenticated: true, telemetry, status: res.status };
}

/**
 * 3. getRideHistory() — Live Ather API only
 */
export async function getRideHistory(
  auth: AtherAuthContext
): Promise<{
  authenticated: boolean;
  rides: RideRecord[];
  status: number;
  error?: string;
}> {
  if (!auth.bearerToken || !auth.scooterId) {
    return {
      authenticated: false,
      rides: [],
      status: 401,
      error: 'Not logged in.',
    };
  }

  const def = ATHER_ENDPOINT_REGISTRY.rideHistory;
  const url = resolveEndpointUrl(def.base, def.pathTemplate, auth.scooterId);
  const res = await fetchAtherRaw<unknown>(url, auth);

  if (!res.ok || !res.data) {
    return {
      authenticated: true,
      rides: [],
      status: res.status,
      error: res.error || `Failed to fetch ride history (HTTP ${res.status})`,
    };
  }

  const rawList = Array.isArray(res.data)
    ? res.data
    : Array.isArray(asRecord(res.data).rides)
      ? (asRecord(res.data).rides as unknown[])
      : Array.isArray(asRecord(res.data).data)
        ? (asRecord(res.data).data as unknown[])
        : [];

  const rides: RideRecord[] = rawList.map((item, idx) => {
    const r = asRecord(item);
    const distanceKm = asNum(r.distanceKm ?? r.distance ?? r.trip_distance, 0);
    const energyConsumedWh = asNum(r.energyConsumedWh ?? r.energyWh ?? r.energy_consumed, 0);
    const efficiencyWhKm =
      asNum(r.efficiencyWhKm ?? r.efficiency, 0) ||
      (distanceKm > 0 ? Math.round(energyConsumedWh / distanceKm) : 0);

    return {
      id: asStr(r.id ?? r.rideId ?? r.ride_id, `ride-${idx}`),
      startTime: asStr(r.startTime ?? r.startedAt ?? r.start_time, new Date().toISOString()),
      endTime: asStr(r.endTime ?? r.endedAt ?? r.end_time, new Date().toISOString()),
      durationMinutes: asNum(r.durationMinutes ?? r.duration, 0),
      distanceKm,
      avgSpeedKmh: asNum(r.avgSpeedKmh ?? r.avgSpeed ?? r.avg_speed, 0),
      topSpeedKmh: asNum(r.topSpeedKmh ?? r.maxSpeed ?? r.top_speed, 0),
      efficiencyWhKm,
      energyConsumedWh,
      startSoc: asNum(r.startSoc ?? r.start_soc, 0),
      endSoc: asNum(r.endSoc ?? r.end_soc, 0),
      dominantMode: normalizeRideMode(r.dominantMode ?? r.mode),
      startLocationName: asStr(r.startLocationName ?? r.start_location, undefined),
      endLocationName: asStr(r.endLocationName ?? r.end_location, undefined),
    };
  });

  return { authenticated: true, rides, status: res.status };
}

/**
 * 4. getChargingHistory() — Live Ather API only
 */
export async function getChargingHistory(
  auth: AtherAuthContext
): Promise<{
  authenticated: boolean;
  sessions: ChargingSession[];
  status: number;
  error?: string;
}> {
  if (!auth.bearerToken || !auth.scooterId) {
    return {
      authenticated: false,
      sessions: [],
      status: 401,
      error: 'Not logged in.',
    };
  }

  const def = ATHER_ENDPOINT_REGISTRY.chargingHistory;
  const url = resolveEndpointUrl(def.base, def.pathTemplate, auth.scooterId);
  const res = await fetchAtherRaw<unknown>(url, auth);

  if (!res.ok || !res.data) {
    return {
      authenticated: true,
      sessions: [],
      status: res.status,
      error: res.error || `Failed to fetch charging history (HTTP ${res.status})`,
    };
  }

  const rawList = Array.isArray(res.data)
    ? res.data
    : Array.isArray(asRecord(res.data).sessions)
      ? (asRecord(res.data).sessions as unknown[])
      : Array.isArray(asRecord(res.data).data)
        ? (asRecord(res.data).data as unknown[])
        : [];

  const sessions: ChargingSession[] = rawList.map((item, idx) => {
    const s = asRecord(item);
    return {
      id: asStr(s.id ?? s.sessionId, `chg-${idx}`),
      startTime: asStr(s.startTime ?? s.startedAt, new Date().toISOString()),
      endTime: asStr(s.endTime ?? s.endedAt, new Date().toISOString()),
      durationMinutes: asNum(s.durationMinutes ?? s.duration, 0),
      startSoc: asNum(s.startSoc, 0),
      endSoc: asNum(s.endSoc, 0),
      energyAddedKwh: asNum(s.energyAddedKwh ?? s.energyKwh, 0),
      chargerType: asStr(s.chargerType ?? s.charger, 'Ather Charger'),
      avgPowerW: asNum(s.avgPowerW ?? s.powerW, 0),
    };
  });

  return { authenticated: true, sessions, status: res.status };
}

/**
 * 5. sendVehicleCommand() — Live Ather API only
 */
export async function sendVehicleCommand(
  auth: AtherAuthContext,
  command: VehicleCommandType
): Promise<{
  ok: boolean;
  command: VehicleCommandType;
  status: number;
  message: string;
  raw?: unknown;
}> {
  if (!auth.bearerToken || !auth.scooterId) {
    return {
      ok: false,
      command,
      status: 401,
      message: 'Not logged in. Sign in with your Ather mobile number and OTP first.',
    };
  }

  const def = ATHER_ENDPOINT_REGISTRY.commandStopCharging;
  const url = resolveEndpointUrl(def.base, def.pathTemplate, auth.scooterId);
  const res = await fetchAtherRaw(url, auth, {
    method: 'POST',
    body: { command },
  });

  return {
    ok: res.ok,
    command,
    status: res.status,
    message: res.ok
      ? `Command '${command}' accepted by Ather Cloud (${res.latencyMs}ms).`
      : res.error || `Command '${command}' failed (HTTP ${res.status}).`,
    raw: res.data,
  };
}
