'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BatteryCharging,
  BellRing,
  Clock,
  Gauge,
  LogIn,
  PowerOff,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAther } from '@/components/AtherProvider';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Switch,
} from '@/components/ui/primitives';
import {
  calculateTrueRangeByMode,
  detectTyreCheckAlert,
  estimateCommuteDaysRemaining,
} from '@/lib/analytics/calculations';
import { formatDuration, formatRelativeTime } from '@/lib/utils';

export default function OverviewPage() {
  const {
    profile,
    telemetry,
    rides,
    snapshots,
    settings,
    tokenHealth,
    apiError,
    automationLogs,
    lastCommandResult,
    updateSettings,
    sendCommand,
  } = useAther();

  const nowMs = useMemo(() => {
    if (!telemetry?.fetchedAt) return null;
    const t = new Date(telemetry.fetchedAt).getTime();
    return Number.isFinite(t) ? t : null;
  }, [telemetry]);

  const trueModeRanges = useMemo(
    () =>
      telemetry
        ? calculateTrueRangeByMode(telemetry.soc, settings.batteryCapacityKwh, rides)
        : [],
    [telemetry, settings.batteryCapacityKwh, rides]
  );

  const commuteEstimate = useMemo(
    () =>
      telemetry
        ? estimateCommuteDaysRemaining(telemetry.soc, rides, settings)
        : null,
    [telemetry, rides, settings]
  );

  const tyreInsight = useMemo(
    () => detectTyreCheckAlert(rides, nowMs ?? 0),
    [rides, nowMs]
  );

  const staleMinutes = useMemo(() => {
    if (nowMs === null || !telemetry?.lastSyncedAt) return 0;
    const diffMs = nowMs - new Date(telemetry.lastSyncedAt).getTime();
    return Math.round(diffMs / 60000);
  }, [telemetry, nowMs]);

  const isStale = Boolean(telemetry && staleMinutes > 15);

  const snapshotChartData = useMemo(
    () =>
      snapshots.slice(-16).map((s) => ({
        time: new Date(s.sourceTimestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        soc: s.soc,
      })),
    [snapshots]
  );

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const soc = telemetry?.soc ?? 0;
  const strokeDashoffset = circumference - (soc / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Prompt to separate /login page when not connected */}
      {!tokenHealth.configured && (
        <Card className="border-emerald-500/25">
          <CardContent className="flex flex-col sm:flex-row items-center justify-between gap-4 py-5">
            <div className="space-y-1 text-center sm:text-left">
              <div className="text-sm font-semibold text-zinc-100">
                Connect Your Ather Scooter
              </div>
              <p className="text-xs text-zinc-400">
                Sign in with your Ather mobile number and OTP on the login page to load live telemetry.
              </p>
            </div>
            <Link href="/login">
              <Button variant="primary">
                <LogIn className="h-4 w-4" /> Go to Login
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Real API Error Banner */}
      {tokenHealth.configured && apiError && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>
            <strong>Ather API Response:</strong> {apiError} — You can test raw endpoints in{' '}
            <strong>API Inspector</strong>.
          </span>
        </div>
      )}

      {/* Stale Data & Tyre Alert Banners */}
      {isStale && telemetry && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          <span>
            <strong>Stale Telemetry Warning:</strong> Last cloud sync was {staleMinutes} minutes ago (
            {formatRelativeTime(telemetry.lastSyncedAt, nowMs)}).
          </span>
        </div>
      )}

      {tyreInsight.alert && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
            <span>
              <strong>Tyre & Efficiency Check:</strong> {tyreInsight.message}
            </span>
          </div>
          <Badge variant="red">+{tyreInsight.degradationPercent}% Wh/km</Badge>
        </div>
      )}

      {telemetry ? (
        <>
          {/* Top KPI Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Live Battery Gauge */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Live Battery & Charging</CardTitle>
                  <CardDescription>
                    Synced {formatRelativeTime(telemetry.lastSyncedAt, nowMs)}
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    telemetry.chargingStatus === 'charging'
                      ? 'emerald'
                      : telemetry.chargingStatus === 'idle'
                        ? 'cyan'
                        : 'default'
                  }
                >
                  {telemetry.chargingStatus === 'charging' && <Zap className="h-3 w-3" />}
                  {telemetry.chargingStatus.toUpperCase()}
                </Badge>
              </CardHeader>
              <CardContent className="flex items-center gap-6 pt-2">
                <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                  <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      stroke="#27272a"
                      strokeWidth="12"
                      fill="none"
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      stroke={telemetry.chargingStatus === 'charging' ? '#10b981' : '#22d3ee'}
                      strokeWidth="12"
                      strokeLinecap="round"
                      fill="none"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-bold tracking-tight">{telemetry.soc}%</span>
                    <span className="text-[11px] text-zinc-400">{telemetry.activeMode} Mode</span>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs flex-1">
                  <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1.5">
                    <span className="text-zinc-400 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> ETA to Full
                    </span>
                    <span className="font-semibold text-zinc-100">
                      {telemetry.chargingStatus === 'charging' && telemetry.estimatedTimeToFullMinutes
                        ? formatDuration(telemetry.estimatedTimeToFullMinutes)
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1.5">
                    <span className="text-zinc-400 flex items-center gap-1.5">
                      <BatteryCharging className="h-3.5 w-3.5" /> Charger Power
                    </span>
                    <span className="font-semibold text-zinc-100">
                      {telemetry.chargerPowerW ? `${telemetry.chargerPowerW} W` : 'Idle'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1.5">
                    <span className="text-zinc-400 flex items-center gap-1.5">
                      <Gauge className="h-3.5 w-3.5" /> Odometer
                    </span>
                    <span className="font-semibold text-zinc-100">
                      {telemetry.odometerKm.toLocaleString()} km
                    </span>
                  </div>
                  {commuteEstimate && (
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Commute Reserve</span>
                      <span className="font-semibold text-emerald-400">
                        {commuteEstimate.daysRemaining} days ({commuteEstimate.usableRangeKm} km)
                      </span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Per-Mode True Range Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>True Range by Ride Mode</CardTitle>
                <CardDescription>
                  Scaled from rolling Wh/km & {settings.batteryCapacityKwh} kWh pack
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {trueModeRanges.map((item) => {
                  const cloudRange = telemetry.projectedRangeByMode[item.mode];
                  const pct = Math.min(100, Math.round((item.projectedKm / 120) * 100));
                  const isCurrent = telemetry.activeMode === item.mode;
                  return (
                    <div key={item.mode} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-200 flex items-center gap-2">
                          {item.mode}
                          {isCurrent && <Badge variant="emerald">Active</Badge>}
                        </span>
                        <span className="text-zinc-300 font-mono">
                          <strong>{item.projectedKm} km</strong>{' '}
                          <span className="text-zinc-500">
                            {cloudRange != null ? `(cloud: ${cloudRange} km)` : `(${item.estimatedWhKm} Wh/km)`}
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className={
                            isCurrent
                              ? 'h-full rounded-full bg-emerald-400'
                              : 'h-full rounded-full bg-cyan-500/75'
                          }
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Smart Charge Limiter & Remote Actions */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Smart Charge Limiter</CardTitle>
                  <CardDescription>
                    Auto-cutoff at {settings.chargeLimitTargetSoc}% SoC
                  </CardDescription>
                </div>
                <Switch
                  checked={settings.chargeLimitEnabled}
                  onCheckedChange={(checked) => updateSettings({ chargeLimitEnabled: checked })}
                  label="Enable smart charge limiter"
                />
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-400">Target Cutoff SoC</span>
                    <span className="font-semibold text-emerald-400">
                      {settings.chargeLimitTargetSoc}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={100}
                    step={5}
                    value={settings.chargeLimitTargetSoc}
                    onChange={(e) =>
                      updateSettings({ chargeLimitTargetSoc: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-zinc-500">
                    <span>60%</span>
                    <span>80% (Daily)</span>
                    <span>100%</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void sendCommand('stop_charging')}
                  >
                    <PowerOff className="h-3.5 w-3.5" />
                    Stop Charge
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void sendCommand('ping_vehicle')}
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    Ping / Locate
                  </Button>
                </div>

                {lastCommandResult && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-[11px] text-zinc-300">
                    {lastCommandResult}
                  </div>
                )}

                {automationLogs.length > 0 && (
                  <div className="text-[11px] text-zinc-400 truncate">
                    Latest: {automationLogs[0].message}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 24h Battery History */}
          <Card>
            <CardHeader>
              <CardTitle>24h Battery History (Deduplicated Snapshots)</CardTitle>
              <CardDescription>
                {snapshots.length} stored snapshots · {profile?.model || 'Ather'} · Firmware{' '}
                {profile?.firmwareVersion || '—'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {snapshotChartData.length === 0 ? (
                <p className="text-xs text-zinc-500 py-8 text-center">
                  No telemetry snapshots recorded yet. Keep polling enabled or click Sync Now.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={snapshotChartData}>
                      <defs>
                        <linearGradient id="socGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="time"
                        stroke="#71717a"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        stroke="#71717a"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        unit="%"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#18181b',
                          border: '1px solid #27272a',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="soc"
                        stroke="#10b981"
                        strokeWidth={2}
                        fill="url(#socGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <div className="text-sm font-medium text-zinc-200">
              Waiting for Live Ather Telemetry
            </div>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Sign in above with your Ather mobile number and OTP (or inspect endpoints in API Inspector) to load live scooter data.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
