'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BarChart3,
  BatteryCharging,
  Code2,
  Gauge,
  LogIn,
  RefreshCw,
  Route,
  Settings,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAther } from './AtherProvider';
import { Badge, Button, Switch } from './ui/primitives';

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: Gauge },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/rides', label: 'Trip Logs', icon: Route },
  { href: '/inspector', label: 'API Inspector', icon: Code2 },
  { href: '/settings', label: 'Settings', icon: Settings },
  { href: '/login', label: 'Login', icon: LogIn },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    profile,
    settings,
    tokenHealth,
    isRefreshing,
    backoffSeconds,
    updateSettings,
    refreshAll,
  } = useAther();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-zinc-800/80 md:bg-zinc-950/90 md:sticky md:top-0 md:h-screen">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-zinc-800/80">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
            <BatteryCharging className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-zinc-100">AtherPulse</div>
            <div className="text-[11px] text-zinc-400">Rizta & 450 Companion</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-800/80 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Auto-Polling</span>
            <Switch
              checked={settings.pollingEnabled}
              onCheckedChange={(checked) => updateSettings({ pollingEnabled: checked })}
              label="Toggle auto-polling"
            />
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Ather Cloud</span>
              {tokenHealth.configured ? (
                <Badge variant="emerald">
                  <ShieldCheck className="h-3 w-3" /> Live
                </Badge>
              ) : (
                <Badge variant="amber">
                  <WifiOff className="h-3 w-3" /> Logged Out
                </Badge>
              )}
            </div>
            <div className="text-[11px] text-zinc-500 truncate">
              {profile?.model || 'Ather Rizta / 450'}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-950/85 px-4 py-3 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <Activity className="h-4 w-4 text-emerald-400 shrink-0 md:hidden" />
            <span className="text-sm font-semibold truncate">
              {profile?.model || 'Ather Dashboard'}
            </span>
            <Badge variant={tokenHealth.configured ? 'emerald' : 'amber'}>
              {tokenHealth.configured ? 'Live Ather API' : 'Not Logged In'}
            </Badge>
            {backoffSeconds > 0 && (
              <Badge variant="red">Backoff {backoffSeconds}s</Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refreshAll()}
              disabled={isRefreshing || !tokenHealth.configured}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
              <span className="hidden sm:inline">{isRefreshing ? 'Syncing…' : 'Sync Now'}</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 pb-20 md:pb-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-zinc-800 bg-zinc-950/95 py-2 backdrop-blur-md md:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center gap-1 px-2 py-1 text-[11px]',
                active ? 'text-emerald-400' : 'text-zinc-400'
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label.split(' ')[0]}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
