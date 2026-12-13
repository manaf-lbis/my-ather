import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { LiveTelemetry, TelemetrySnapshot } from '@/types/ather';

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'ather-snapshots')
  : path.join(process.cwd(), '.data');
const SNAPSHOTS_FILE = path.join(DATA_DIR, 'telemetry-snapshots.json');
const MAX_SNAPSHOTS = 500;

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function readSnapshots(): Promise<{
  snapshots: TelemetrySnapshot[];
  dedupedCount: number;
}> {
  try {
    const raw = await fs.readFile(SNAPSHOTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { snapshots?: TelemetrySnapshot[]; dedupedCount?: number };
    if (Array.isArray(parsed.snapshots)) {
      return {
        snapshots: parsed.snapshots,
        dedupedCount: parsed.dedupedCount ?? 0,
      };
    }
  } catch {
    // File does not exist yet
  }
  return { snapshots: [], dedupedCount: 0 };
}

/**
 * Deduplicates repeated cached cloud readings with identical source timestamps.
 */
export async function recordTelemetrySnapshot(telemetry: LiveTelemetry): Promise<{
  inserted: boolean;
  totalSnapshots: number;
  dedupedCount: number;
}> {
  await ensureDataDir();
  const current = await readSnapshots();
  const list = [...current.snapshots];

  const sourceTs = telemetry.lastSyncedAt;
  const alreadyExists = list.some((s) => s.sourceTimestamp === sourceTs);

  if (alreadyExists) {
    const nextDeduped = current.dedupedCount + 1;
    await fs.writeFile(
      SNAPSHOTS_FILE,
      JSON.stringify({ snapshots: list, dedupedCount: nextDeduped }, null, 2),
      'utf8'
    );
    return {
      inserted: false,
      totalSnapshots: list.length,
      dedupedCount: nextDeduped,
    };
  }

  const nextSnap: TelemetrySnapshot = {
    id: `snap-${Date.now()}`,
    sourceTimestamp: sourceTs,
    recordedAt: telemetry.fetchedAt,
    soc: telemetry.soc,
    chargingStatus: telemetry.chargingStatus,
    odometerKm: telemetry.odometerKm,
  };

  list.push(nextSnap);
  const trimmed = list.slice(-MAX_SNAPSHOTS);

  await fs.writeFile(
    SNAPSHOTS_FILE,
    JSON.stringify({ snapshots: trimmed, dedupedCount: current.dedupedCount }, null, 2),
    'utf8'
  );

  return {
    inserted: true,
    totalSnapshots: trimmed.length,
    dedupedCount: current.dedupedCount,
  };
}
