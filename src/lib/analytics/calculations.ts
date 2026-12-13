import type {
  ChargingSession,
  DashboardSettings,
  RideMode,
  RideRecord,
} from '@/types/ather';

export interface ModeRangeEstimate {
  mode: RideMode;
  projectedKm: number;
  estimatedWhKm: number;
}

export interface SpeedBandStat {
  band: '<25 km/h' | '25–35 km/h' | '35–45 km/h' | '>45 km/h';
  rideCount: number;
  totalDistanceKm: number;
  avgEfficiencyWhKm: number;
  avgSpeedKmh: number;
}

export interface TyreCheckInsight {
  alert: boolean;
  degradationPercent: number;
  recentAvgWhKm: number;
  baselineAvgWhKm: number;
  recentAvgSpeedKmh: number;
  baselineAvgSpeedKmh: number;
  message: string;
}

export interface ParkedDrainEvent {
  id: string;
  fromRideId: string;
  toRideId: string;
  parkedFrom: string;
  parkedUntil: string;
  parkedHours: number;
  startSoc: number;
  endSoc: number;
  socLost: number;
  drainPer24hPercent: number;
}

export interface CostSavingsSummary {
  totalDistanceKm: number;
  totalEnergyKwh: number;
  electricityCostInr: number;
  costPerKmInr: number;
  equivalentPetrolCostInr: number;
  totalSavingsInr: number;
}

export interface CommuteReserveEstimate {
  usableSocPercent: number;
  usableRangeKm: number;
  daysRemaining: number;
  reserveSocPercent: number;
}

export interface DailyRideTrendPoint {
  date: string;
  distanceKm: number;
  avgEfficiencyWhKm: number;
  energyKwh: number;
}

const MODE_MULTIPLIERS: Record<RideMode, number> = {
  SmartEco: 0.84,
  Zip: 1.0,
  Eco: 0.92,
  Ride: 1.0,
  Sport: 1.14,
  Warp: 1.28,
};

export function computeRollingAvgWhKm(rides: RideRecord[], fallback = 32): number {
  if (rides.length === 0) return fallback;
  const totalDist = rides.reduce((acc, r) => acc + Math.max(0, r.distanceKm), 0);
  const totalWh = rides.reduce((acc, r) => acc + Math.max(0, r.energyConsumedWh), 0);
  if (totalDist <= 0) return fallback;
  return Number((totalWh / totalDist).toFixed(1));
}

/**
 * 1. True Range & Per-Mode Scaling
 */
export function calculateTrueRangeByMode(
  soc: number,
  batteryCapacityKwh: number,
  rides: RideRecord[]
): ModeRangeEstimate[] {
  const clampedSoc = Math.max(0, Math.min(100, soc));
  const usableWh = (clampedSoc / 100) * Math.max(0.5, batteryCapacityKwh) * 1000;
  const baseWhKm = computeRollingAvgWhKm(rides, 32);

  return (Object.keys(MODE_MULTIPLIERS) as RideMode[]).map((mode) => {
    const modeWhKm = Number((baseWhKm * MODE_MULTIPLIERS[mode]).toFixed(1));
    const projectedKm = modeWhKm > 0 ? Math.round(usableWh / modeWhKm) : 0;
    return {
      mode,
      projectedKm,
      estimatedWhKm: modeWhKm,
    };
  });
}

/**
 * 2. Efficiency & Speed-Band Correlation
 */
export function calculateSpeedBandEfficiency(rides: RideRecord[]): SpeedBandStat[] {
  const buckets: Record<SpeedBandStat['band'], RideRecord[]> = {
    '<25 km/h': [],
    '25–35 km/h': [],
    '35–45 km/h': [],
    '>45 km/h': [],
  };

  for (const ride of rides) {
    if (ride.avgSpeedKmh < 25) buckets['<25 km/h'].push(ride);
    else if (ride.avgSpeedKmh <= 35) buckets['25–35 km/h'].push(ride);
    else if (ride.avgSpeedKmh <= 45) buckets['35–45 km/h'].push(ride);
    else buckets['>45 km/h'].push(ride);
  }

  return (Object.keys(buckets) as SpeedBandStat['band'][]).map((band) => {
    const list = buckets[band];
    if (list.length === 0) {
      return {
        band,
        rideCount: 0,
        totalDistanceKm: 0,
        avgEfficiencyWhKm: 0,
        avgSpeedKmh: 0,
      };
    }
    const totalDist = list.reduce((s, r) => s + r.distanceKm, 0);
    const totalWh = list.reduce((s, r) => s + r.energyConsumedWh, 0);
    const avgSpeed = list.reduce((s, r) => s + r.avgSpeedKmh, 0) / list.length;

    return {
      band,
      rideCount: list.length,
      totalDistanceKm: Number(totalDist.toFixed(1)),
      avgEfficiencyWhKm: totalDist > 0 ? Number((totalWh / totalDist).toFixed(1)) : 0,
      avgSpeedKmh: Number(avgSpeed.toFixed(1)),
    };
  });
}

/**
 * 3. Sustained Efficiency Drop / Tyre Check Alert
 * Compares rolling 5-ride Wh/km against 30-day baseline under similar speeds (±10 km/h).
 */
export function detectTyreCheckAlert(
  rides: RideRecord[],
  nowMs = Date.now()
): TyreCheckInsight {
  if (rides.length < 6) {
    return {
      alert: false,
      degradationPercent: 0,
      recentAvgWhKm: computeRollingAvgWhKm(rides),
      baselineAvgWhKm: computeRollingAvgWhKm(rides),
      recentAvgSpeedKmh: 0,
      baselineAvgSpeedKmh: 0,
      message: 'Need at least 6 rides to compare rolling 5-ride efficiency against 30-day baseline.',
    };
  }

  const sorted = [...rides].sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );

  const recent5 = sorted.slice(0, 5);
  const recentAvgWhKm = computeRollingAvgWhKm(recent5);
  const recentAvgSpeedKmh = Number(
    (recent5.reduce((s, r) => s + r.avgSpeedKmh, 0) / recent5.length).toFixed(1)
  );

  const thirtyDaysAgoMs = nowMs - 30 * 24 * 3600 * 1000;
  const olderIn30Days = sorted.slice(5).filter((r) => {
    const t = new Date(r.startTime).getTime();
    return t >= thirtyDaysAgoMs && Math.abs(r.avgSpeedKmh - recentAvgSpeedKmh) <= 10;
  });

  const baselinePool =
    olderIn30Days.length >= 2
      ? olderIn30Days
      : sorted.slice(5);

  const baselineAvgWhKm = computeRollingAvgWhKm(baselinePool);
  const baselineAvgSpeedKmh = Number(
    (
      baselinePool.reduce((s, r) => s + r.avgSpeedKmh, 0) /
      Math.max(1, baselinePool.length)
    ).toFixed(1)
  );

  const degradationPercent =
    baselineAvgWhKm > 0
      ? Number((((recentAvgWhKm - baselineAvgWhKm) / baselineAvgWhKm) * 100).toFixed(1))
      : 0;

  const alert = degradationPercent > 12;

  return {
    alert,
    degradationPercent,
    recentAvgWhKm,
    baselineAvgWhKm,
    recentAvgSpeedKmh,
    baselineAvgSpeedKmh,
    message: alert
      ? `Rolling 5-ride consumption (${recentAvgWhKm} Wh/km) is ${degradationPercent}% higher than your 30-day baseline (${baselineAvgWhKm} Wh/km) at ~${recentAvgSpeedKmh} km/h. Check tyre pressure (recommended 28–30 PSI) or brake drag.`
      : `Efficiency is within normal range (${degradationPercent > 0 ? `+${degradationPercent}%` : `${degradationPercent}%`} vs 30-day baseline).`,
  };
}

/**
 * 4. Parked Battery Drain (Vampire Drain)
 */
export function calculateParkedDrainEvents(
  rides: RideRecord[],
  chargingSessions: ChargingSession[]
): { events: ParkedDrainEvent[]; avgDrainPer24hPercent: number } {
  if (rides.length < 2) {
    return { events: [], avgDrainPer24hPercent: 0 };
  }

  const sortedRides = [...rides].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  const events: ParkedDrainEvent[] = [];

  for (let i = 0; i < sortedRides.length - 1; i++) {
    const prev = sortedRides[i];
    const next = sortedRides[i + 1];

    const gapStartMs = new Date(prev.endTime).getTime();
    const gapEndMs = new Date(next.startTime).getTime();
    const parkedHours = (gapEndMs - gapStartMs) / (1000 * 3600);

    if (parkedHours < 1) continue;

    const chargedInBetween = chargingSessions.some((chg) => {
      const cStart = new Date(chg.startTime).getTime();
      const cEnd = new Date(chg.endTime).getTime();
      return cEnd >= gapStartMs && cStart <= gapEndMs;
    });

    if (chargedInBetween) continue;

    const socLost = Number((prev.endSoc - next.startSoc).toFixed(1));
    if (socLost < 0) continue; // Ignore anomalous SoC jumps if unrecorded charge occurred

    const drainPer24hPercent = Number(((socLost / parkedHours) * 24).toFixed(2));
    events.push({
      id: `drain-${prev.id}-${next.id}`,
      fromRideId: prev.id,
      toRideId: next.id,
      parkedFrom: prev.endTime,
      parkedUntil: next.startTime,
      parkedHours: Number(parkedHours.toFixed(1)),
      startSoc: prev.endSoc,
      endSoc: next.startSoc,
      socLost,
      drainPer24hPercent,
    });
  }

  const avgDrainPer24hPercent =
    events.length > 0
      ? Number(
          (
            events.reduce((s, e) => s + e.drainPer24hPercent, 0) / events.length
          ).toFixed(2)
        )
      : 0;

  return { events: events.reverse(), avgDrainPer24hPercent };
}

/**
 * 5. Cost & Savings Calculator
 */
export function calculateCostAndSavings(
  rides: RideRecord[],
  settings: Pick<
    DashboardSettings,
    'electricityRateInrPerKwh' | 'petrolPriceInrPerLiter' | 'iceMileageKmPerLiter'
  >
): CostSavingsSummary {
  const totalDistanceKm = Number(
    rides.reduce((s, r) => s + Math.max(0, r.distanceKm), 0).toFixed(1)
  );
  const totalEnergyKwh = Number(
    (rides.reduce((s, r) => s + Math.max(0, r.energyConsumedWh), 0) / 1000).toFixed(2)
  );

  // Include ~12% AC-to-DC charger efficiency overhead
  const gridEnergyKwh = totalEnergyKwh * 1.12;
  const electricityCostInr = Number(
    (gridEnergyKwh * settings.electricityRateInrPerKwh).toFixed(2)
  );
  const costPerKmInr =
    totalDistanceKm > 0 ? Number((electricityCostInr / totalDistanceKm).toFixed(2)) : 0;

  const litersSaved =
    settings.iceMileageKmPerLiter > 0 ? totalDistanceKm / settings.iceMileageKmPerLiter : 0;
  const equivalentPetrolCostInr = Number(
    (litersSaved * settings.petrolPriceInrPerLiter).toFixed(2)
  );
  const totalSavingsInr = Number(
    Math.max(0, equivalentPetrolCostInr - electricityCostInr).toFixed(2)
  );

  return {
    totalDistanceKm,
    totalEnergyKwh,
    electricityCostInr,
    costPerKmInr,
    equivalentPetrolCostInr,
    totalSavingsInr,
  };
}

/**
 * 6. Daily Commute & Reserve Estimator
 */
export function estimateCommuteDaysRemaining(
  soc: number,
  rides: RideRecord[],
  settings: Pick<
    DashboardSettings,
    'batteryCapacityKwh' | 'dailyCommuteKm' | 'reserveSocPercent'
  >
): CommuteReserveEstimate {
  const usableSocPercent = Math.max(0, Number((soc - settings.reserveSocPercent).toFixed(1)));
  const avgWhKm = computeRollingAvgWhKm(rides, 32);
  const usableWh = (usableSocPercent / 100) * settings.batteryCapacityKwh * 1000;
  const usableRangeKm = avgWhKm > 0 ? Number((usableWh / avgWhKm).toFixed(1)) : 0;
  const daysRemaining =
    settings.dailyCommuteKm > 0
      ? Number((usableRangeKm / settings.dailyCommuteKm).toFixed(1))
      : 0;

  return {
    usableSocPercent,
    usableRangeKm,
    daysRemaining,
    reserveSocPercent: settings.reserveSocPercent,
  };
}

/**
 * Helper: Daily distance & efficiency time-series for Recharts
 */
export function buildDailyRideTrends(rides: RideRecord[]): DailyRideTrendPoint[] {
  const byDate = new Map<string, { dist: number; wh: number }>();

  const sorted = [...rides].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  for (const r of sorted) {
    const day = new Date(r.startTime).toISOString().slice(0, 10);
    const prev = byDate.get(day) ?? { dist: 0, wh: 0 };
    byDate.set(day, {
      dist: prev.dist + r.distanceKm,
      wh: prev.wh + r.energyConsumedWh,
    });
  }

  return Array.from(byDate.entries()).map(([date, v]) => ({
    date,
    distanceKm: Number(v.dist.toFixed(1)),
    avgEfficiencyWhKm: v.dist > 0 ? Number((v.wh / v.dist).toFixed(1)) : 0,
    energyKwh: Number((v.wh / 1000).toFixed(2)),
  }));
}
