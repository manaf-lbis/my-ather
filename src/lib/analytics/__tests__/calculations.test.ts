import { describe, expect, it } from 'vitest';
import {
  calculateCostAndSavings,
  calculateParkedDrainEvents,
  calculateSpeedBandEfficiency,
  calculateTrueRangeByMode,
  detectTyreCheckAlert,
  estimateCommuteDaysRemaining,
} from '../calculations';
import type { ChargingSession, RideRecord } from '@/types/ather';

const makeRide = (overrides: Partial<RideRecord> & { id: string }): RideRecord => ({
  startTime: '2026-12-10T08:00:00.000Z',
  endTime: '2026-12-10T08:30:00.000Z',
  durationMinutes: 30,
  distanceKm: 10,
  avgSpeedKmh: 30,
  topSpeedKmh: 55,
  efficiencyWhKm: 30,
  energyConsumedWh: 300,
  startSoc: 80,
  endSoc: 70,
  dominantMode: 'Ride',
  ...overrides,
});

describe('Ather Analytics Calculation Engine', () => {
  it('scales true range across all 5 ride modes from rolling Wh/km', () => {
    const rides = [makeRide({ id: 'r1', distanceKm: 20, energyConsumedWh: 640 })]; // 32 Wh/km
    const estimates = calculateTrueRangeByMode(80, 3.7, rides);

    expect(estimates).toHaveLength(6);
    const rideEst = estimates.find((e) => e.mode === 'Ride');
    const smartEcoEst = estimates.find((e) => e.mode === 'SmartEco');
    const warpEst = estimates.find((e) => e.mode === 'Warp');

    expect(rideEst?.estimatedWhKm).toBe(32);
    expect(rideEst?.projectedKm).toBe(93); // (0.8 * 3700) / 32 = 92.5 -> 93
    expect(smartEcoEst!.projectedKm).toBeGreaterThan(rideEst!.projectedKm);
    expect(warpEst!.projectedKm).toBeLessThan(rideEst!.projectedKm);
  });

  it('groups rides into 4 speed-band efficiency buckets', () => {
    const rides = [
      makeRide({ id: 'r1', avgSpeedKmh: 20, distanceKm: 10, energyConsumedWh: 280 }),
      makeRide({ id: 'r2', avgSpeedKmh: 30, distanceKm: 10, energyConsumedWh: 310 }),
      makeRide({ id: 'r3', avgSpeedKmh: 40, distanceKm: 10, energyConsumedWh: 330 }),
      makeRide({ id: 'r4', avgSpeedKmh: 52, distanceKm: 10, energyConsumedWh: 390 }),
    ];

    const bands = calculateSpeedBandEfficiency(rides);
    expect(bands.map((b) => b.avgEfficiencyWhKm)).toEqual([28, 31, 33, 39]);
  });

  it('triggers tyre check alert when rolling 5-ride Wh/km degrades >12%', () => {
    const now = new Date('2026-12-13T12:00:00.000Z').getTime();
    const rides: RideRecord[] = [
      // 5 recent inefficient rides (~38 Wh/km)
      ...Array.from({ length: 5 }, (_, i) =>
        makeRide({
          id: `recent-${i}`,
          startTime: new Date(now - (i + 1) * 3600 * 1000).toISOString(),
          endTime: new Date(now - i * 3600 * 1000).toISOString(),
          avgSpeedKmh: 28,
          distanceKm: 10,
          energyConsumedWh: 380,
        })
      ),
      // 3 baseline rides in last 30d (~30 Wh/km)
      ...Array.from({ length: 3 }, (_, i) =>
        makeRide({
          id: `base-${i}`,
          startTime: new Date(now - (i + 10) * 24 * 3600 * 1000).toISOString(),
          endTime: new Date(now - (i + 10) * 24 * 3600 * 1000 + 1800 * 1000).toISOString(),
          avgSpeedKmh: 29,
          distanceKm: 10,
          energyConsumedWh: 300,
        })
      ),
    ];

    const insight = detectTyreCheckAlert(rides, now);
    expect(insight.alert).toBe(true);
    expect(insight.degradationPercent).toBeCloseTo(26.7, 1);
  });

  it('calculates parked vampire drain only when no charging occurred between rides', () => {
    const rides = [
      makeRide({
        id: 'r1',
        startTime: '2026-12-10T08:00:00.000Z',
        endTime: '2026-12-10T08:30:00.000Z',
        endSoc: 70,
      }),
      makeRide({
        id: 'r2',
        startTime: '2026-12-11T08:30:00.000Z', // exactly 24h later
        endTime: '2026-12-11T09:00:00.000Z',
        startSoc: 67,
        endSoc: 55,
      }),
      makeRide({
        id: 'r3',
        startTime: '2026-12-12T09:00:00.000Z',
        endTime: '2026-12-12T09:30:00.000Z',
        startSoc: 90,
      }),
    ];

    const sessions: ChargingSession[] = [
      {
        id: 'c1',
        startTime: '2026-12-11T20:00:00.000Z',
        endTime: '2026-12-11T22:00:00.000Z',
        durationMinutes: 120,
        startSoc: 55,
        endSoc: 90,
        energyAddedKwh: 1.3,
        chargerType: 'Ather Dot',
        avgPowerW: 740,
      },
    ];

    const drain = calculateParkedDrainEvents(rides, sessions);
    expect(drain.events).toHaveLength(1);
    expect(drain.events[0].socLost).toBe(3);
    expect(drain.events[0].drainPer24hPercent).toBe(3);
    expect(drain.avgDrainPer24hPercent).toBe(3);
  });

  it('computes electricity cost, petrol savings, and commute reserve days', () => {
    const rides = [makeRide({ id: 'r1', distanceKm: 90, energyConsumedWh: 3000 })]; // 3 kWh
    const cost = calculateCostAndSavings(rides, {
      electricityRateInrPerKwh: 8,
      petrolPriceInrPerLiter: 100,
      iceMileageKmPerLiter: 45,
    });

    // 3 kWh * 1.12 = 3.36 kWh * 8 = 26.88 INR; Petrol = (90/45)*100 = 200 INR
    expect(cost.electricityCostInr).toBeCloseTo(26.88, 2);
    expect(cost.equivalentPetrolCostInr).toBe(200);
    expect(cost.totalSavingsInr).toBeCloseTo(173.12, 2);

    const reserve = estimateCommuteDaysRemaining(75, rides, {
      batteryCapacityKwh: 3.7,
      dailyCommuteKm: 25,
      reserveSocPercent: 15,
    });
    expect(reserve.usableSocPercent).toBe(60);
    expect(reserve.daysRemaining).toBeGreaterThan(2);
  });
});
