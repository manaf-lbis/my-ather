'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_DASHBOARD_SETTINGS,
  type ChargingSession,
  type DashboardSettings,
  type LiveTelemetry,
  type RideRecord,
  type TelemetrySnapshot,
  type VehicleCommandType,
  type VehicleProfile,
} from '@/types/ather';

const SETTINGS_STORAGE_KEY = 'ather_dashboard_settings_v1';

export interface TokenHealth {
  configured: boolean;
  hasEnvToken: boolean;
  hasSessionOverride: boolean;
  scooterIdMasked: string | null;
}

export interface AutomationLogEntry {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'error';
}

interface AtherContextValue {
  profile: VehicleProfile | null;
  telemetry: LiveTelemetry | null;
  rides: RideRecord[];
  chargingSessions: ChargingSession[];
  snapshots: TelemetrySnapshot[];
  dedupedCount: number;
  settings: DashboardSettings;
  tokenHealth: TokenHealth;
  isLoading: boolean;
  isRefreshing: boolean;
  apiError: string | null;
  backoffSeconds: number;
  consecutiveErrors: number;
  automationLogs: AutomationLogEntry[];
  lastCommandResult: string | null;
  refreshAll: () => Promise<void>;
  updateSettings: (patch: Partial<DashboardSettings>) => void;
  sendCommand: (command: VehicleCommandType) => Promise<{ ok: boolean; message: string }>;
  refreshTokenStatus: () => Promise<void>;
}

const AtherContext = createContext<AtherContextValue | null>(null);

export function AtherProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<VehicleProfile | null>(null);
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [rides, setRides] = useState<RideRecord[]>([]);
  const [chargingSessions, setChargingSessions] = useState<ChargingSession[]>([]);
  const [snapshots, setSnapshots] = useState<TelemetrySnapshot[]>([]);
  const [dedupedCount, setDedupedCount] = useState(0);
  const [settings, setSettings] = useState<DashboardSettings>(DEFAULT_DASHBOARD_SETTINGS);
  const [tokenHealth, setTokenHealth] = useState<TokenHealth>({
    configured: false,
    hasEnvToken: false,
    hasSessionOverride: false,
    scooterIdMasked: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [consecutiveErrors, setConsecutiveErrors] = useState(0);
  const [backoffSeconds, setBackoffSeconds] = useState(0);
  const [automationLogs, setAutomationLogs] = useState<AutomationLogEntry[]>([]);
  const [lastCommandResult, setLastCommandResult] = useState<string | null>(null);

  const lastChargeLimitTriggerRef = useRef<number>(0);

  const pushLog = useCallback((message: string, type: AutomationLogEntry['type'] = 'info') => {
    setAutomationLogs((prev) => [
      { id: `${Date.now()}-${Math.random()}`, timestamp: new Date().toISOString(), message, type },
      ...prev.slice(0, 24),
    ]);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<DashboardSettings>;
          setSettings((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // ignore invalid storage
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const updateSettings = useCallback((patch: Partial<DashboardSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const refreshTokenStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/session/token', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as TokenHealth;
        setTokenHealth(data);
      }
    } catch {
      // ignore
    }
  }, []);

  const sendCommand = useCallback(
    async (command: VehicleCommandType): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch('/api/ather/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command }),
        });
        const data = (await res.json()) as { ok: boolean; message: string };
        setLastCommandResult(data.message);
        pushLog(data.message, data.ok ? 'success' : 'error');
        return { ok: data.ok, message: data.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Command request failed';
        setLastCommandResult(msg);
        pushLog(msg, 'error');
        return { ok: false, message: msg };
      }
    },
    [pushLog]
  );

  const evaluateChargeLimiter = useCallback(
    async (live: LiveTelemetry, currentSettings: DashboardSettings) => {
      if (!currentSettings.chargeLimitEnabled) return;
      if (live.chargingStatus !== 'charging') return;
      if (live.soc < currentSettings.chargeLimitTargetSoc) return;

      const now = Date.now();
      if (now - lastChargeLimitTriggerRef.current < 15 * 60 * 1000) return;
      lastChargeLimitTriggerRef.current = now;

      pushLog(
        `Charge Limiter triggered: SoC (${live.soc}%) reached target (${currentSettings.chargeLimitTargetSoc}%).`,
        'warning'
      );

      if (currentSettings.autoStopAtherCommand) {
        await sendCommand('stop_charging');
      }

      if (currentSettings.webhookEnabled && currentSettings.webhookUrl.trim()) {
        try {
          const res = await fetch('/api/webhook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: currentSettings.webhookUrl.trim(),
              payload: {
                event: 'ather_charge_limit_reached',
                soc: live.soc,
                targetSoc: currentSettings.chargeLimitTargetSoc,
                odometerKm: live.odometerKm,
                timestamp: new Date().toISOString(),
              },
            }),
          });
          const wData = (await res.json()) as { ok: boolean; status?: number; error?: string };
          pushLog(
            wData.ok
              ? `Smart-plug webhook delivered (HTTP ${wData.status}).`
              : `Webhook failed: ${wData.error || `HTTP ${wData.status}`}`,
            wData.ok ? 'success' : 'error'
          );
        } catch (err) {
          pushLog(
            `Webhook error: ${err instanceof Error ? err.message : 'Network error'}`,
            'error'
          );
        }
      }
    },
    [pushLog, sendCommand]
  );

  const refreshAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [profRes, telRes, ridesRes, chgRes, snapRes] = await Promise.all([
        fetch('/api/ather/profile', { cache: 'no-store' }),
        fetch('/api/ather/telemetry', { cache: 'no-store' }),
        fetch('/api/ather/rides', { cache: 'no-store' }),
        fetch('/api/ather/charging', { cache: 'no-store' }),
        fetch('/api/snapshots', { cache: 'no-store' }),
      ]);

      const profData = await profRes.json();
      const telData = await telRes.json();
      const ridesData = await ridesRes.json();
      const chgData = await chgRes.json();
      const snapData = await snapRes.json();

      setProfile(profData?.profile ?? null);
      if (telData?.telemetry) {
        setTelemetry(telData.telemetry);
        await evaluateChargeLimiter(telData.telemetry, settings);
      } else {
        setTelemetry(null);
      }

      setRides(Array.isArray(ridesData?.rides) ? ridesData.rides : []);
      setChargingSessions(Array.isArray(chgData?.sessions) ? chgData.sessions : []);

      if (Array.isArray(snapData?.snapshots)) {
        setSnapshots(snapData.snapshots);
        setDedupedCount(snapData.dedupedCount ?? 0);
      }

      const errMsg = telData?.error || profData?.error || null;
      setApiError(errMsg);

      const upstreamStatus = telData?.status ?? 200;
      if (telData?.authenticated && [401, 403, 429].includes(upstreamStatus)) {
        setConsecutiveErrors((prev) => {
          const nextErr = prev + 1;
          const nextBackoff = Math.min(1800, 15 * Math.pow(2, nextErr - 1));
          setBackoffSeconds(nextBackoff);
          pushLog(
            `Upstream HTTP ${upstreamStatus} detected. Exponential backoff active (${nextBackoff}s).`,
            'warning'
          );
          return nextErr;
        });
      } else {
        setConsecutiveErrors(0);
        setBackoffSeconds(0);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [evaluateChargeLimiter, pushLog, settings]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshTokenStatus();
      void refreshAll();
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!settings.pollingEnabled || !tokenHealth.configured) return;

    const baseIntervalSec =
      telemetry?.chargingStatus === 'charging'
        ? settings.pollingIntervalChargingSec
        : settings.pollingIntervalIdleSec;

    const waitSec = backoffSeconds > 0 ? backoffSeconds : Math.max(5, baseIntervalSec);

    const timer = setTimeout(() => {
      void refreshAll();
    }, waitSec * 1000);

    return () => clearTimeout(timer);
  }, [
    settings.pollingEnabled,
    settings.pollingIntervalChargingSec,
    settings.pollingIntervalIdleSec,
    tokenHealth.configured,
    telemetry?.chargingStatus,
    backoffSeconds,
    refreshAll,
  ]);

  return (
    <AtherContext.Provider
      value={{
        profile,
        telemetry,
        rides,
        chargingSessions,
        snapshots,
        dedupedCount,
        settings,
        tokenHealth,
        isLoading,
        isRefreshing,
        apiError,
        backoffSeconds,
        consecutiveErrors,
        automationLogs,
        lastCommandResult,
        refreshAll,
        updateSettings,
        sendCommand,
        refreshTokenStatus,
      }}
    >
      {children}
    </AtherContext.Provider>
  );
}

export function useAther() {
  const ctx = useContext(AtherContext);
  if (!ctx) {
    throw new Error('useAther must be used inside AtherProvider');
  }
  return ctx;
}
