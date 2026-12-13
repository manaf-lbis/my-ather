'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fuel,
  IndianRupee,
  Moon,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAther } from '@/components/AtherProvider';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives';
import {
  buildDailyRideTrends,
  calculateCostAndSavings,
  calculateParkedDrainEvents,
  calculateSpeedBandEfficiency,
  detectTyreCheckAlert,
} from '@/lib/analytics/calculations';

export default function AnalyticsPage() {
  const { rides, chargingSessions, settings } = useAther();

  const costSummary = useMemo(
    () => calculateCostAndSavings(rides, settings),
    [rides, settings]
  );

  const speedBands = useMemo(() => calculateSpeedBandEfficiency(rides), [rides]);
  const dailyTrends = useMemo(() => buildDailyRideTrends(rides), [rides]);
  const tyreInsight = useMemo(() => {
    const anchorMs =
      rides.length > 0
        ? Math.max(...rides.map((r) => new Date(r.startTime).getTime()))
        : 0;
    return detectTyreCheckAlert(rides, anchorMs);
  }, [rides]);
  const parkedDrain = useMemo(
    () => calculateParkedDrainEvents(rides, chargingSessions),
    [rides, chargingSessions]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Ride & Energy Analytics</h1>
        <p className="text-xs text-zinc-400">
          Efficiency trends, speed-band correlation, parked vampire drain, and ₹ cost savings.
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5 text-emerald-400" />
              Total Petrol Savings
            </CardDescription>
            <CardTitle className="text-2xl text-emerald-400">
              ₹{costSummary.totalSavingsInr.toLocaleString()}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-400">
            EV ₹{costSummary.electricityCostInr} vs Petrol ₹{costSummary.equivalentPetrolCostInr}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <Fuel className="h-3.5 w-3.5 text-cyan-400" />
              Running Cost / km
            </CardDescription>
            <CardTitle className="text-2xl">₹{costSummary.costPerKmInr}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-400">
            {costSummary.totalDistanceKm} km across {costSummary.totalEnergyKwh} kWh
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <Moon className="h-3.5 w-3.5 text-amber-400" />
              Avg Parked Drain
            </CardDescription>
            <CardTitle className="text-2xl">
              {parkedDrain.avgDrainPer24hPercent}% <span className="text-xs font-normal text-zinc-400">/ 24h</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-400">
            Measured across {parkedDrain.events.length} uncharged gaps
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-zinc-300" />
              Tyre & Drag Health
            </CardDescription>
            <CardTitle className="text-xl flex items-center gap-2">
              {tyreInsight.alert ? (
                <Badge variant="red">
                  <AlertTriangle className="h-3 w-3" /> +{tyreInsight.degradationPercent}% Wh/km
                </Badge>
              ) : (
                <Badge variant="emerald">
                  <CheckCircle2 className="h-3 w-3" /> Optimal
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-400">
            Recent {tyreInsight.recentAvgWhKm} vs {tyreInsight.baselineAvgWhKm} Wh/km baseline
          </CardContent>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Daily Distance & Efficiency Trend</CardTitle>
            <CardDescription>Distance (km) vs consumption (Wh/km)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                  <YAxis yAxisId="left" stroke="#71717a" fontSize={11} unit=" km" />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke="#22d3ee"
                    fontSize={11}
                    unit=" Wh"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      border: '1px solid #27272a',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="distanceKm"
                    name="Distance (km)"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="avgEfficiencyWhKm"
                    name="Efficiency (Wh/km)"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Speed-Band vs Efficiency Correlation</CardTitle>
            <CardDescription>Average Wh/km grouped by ride average speed</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={speedBands}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="band" stroke="#71717a" fontSize={11} />
                  <YAxis stroke="#71717a" fontSize={11} unit=" Wh/km" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      border: '1px solid #27272a',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="avgEfficiencyWhKm"
                    name="Avg Wh/km"
                    fill="#34d399"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Parked Drain Log */}
      <Card>
        <CardHeader>
          <CardTitle>Parked Battery Drain (Vampire Drain) Log</CardTitle>
          <CardDescription>
            Intervals between rides with no charging session in between
          </CardDescription>
        </CardHeader>
        <CardContent>
          {parkedDrain.events.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No uncharged multi-hour parking intervals detected in current ride history.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 text-zinc-400">
                  <tr>
                    <th className="py-2 pr-4">Parked Window</th>
                    <th className="py-2 pr-4">Duration</th>
                    <th className="py-2 pr-4">SoC Drop</th>
                    <th className="py-2">Drain Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {parkedDrain.events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-4 text-zinc-300">
                        {new Date(ev.parkedFrom).toLocaleString()} →{' '}
                        {new Date(ev.parkedUntil).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-4">{ev.parkedHours} hrs</td>
                      <td className="py-2.5 pr-4">
                        {ev.startSoc}% → {ev.endSoc}% ({ev.socLost}%)
                      </td>
                      <td className="py-2.5">
                        <Badge variant={ev.drainPer24hPercent > 4 ? 'amber' : 'emerald'}>
                          {ev.drainPer24hPercent}% / 24h
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
