'use client';

import React, { useState } from 'react';
import { KeyRound, Save, Send, ShieldCheck, Trash2, Webhook } from 'lucide-react';
import { useAther } from '@/components/AtherProvider';
import { AtherOtpLoginCard } from '@/components/AtherOtpLoginCard';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Switch } from '@/components/ui/primitives';

export default function SettingsPage() {
  const { settings, tokenHealth, updateSettings, refreshTokenStatus, refreshAll } = useAther();

  const [bearerTokenInput, setBearerTokenInput] = useState('');
  const [scooterIdInput, setScooterIdInput] = useState('');
  const [tokenMessage, setTokenMessage] = useState<string | null>(null);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);

  const handleSaveTokenOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setTokenMessage(null);
    try {
      const res = await fetch('/api/session/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bearerToken: bearerTokenInput,
          scooterId: scooterIdInput || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setTokenMessage(data.error || 'Failed to store encrypted session token.');
        return;
      }
      setBearerTokenInput('');
      setTokenMessage('Encrypted token saved to HTTP-only session cookie.');
      await refreshTokenStatus();
      await refreshAll();
    } catch (err) {
      setTokenMessage(err instanceof Error ? err.message : 'Network error');
    }
  };

  const handleClearTokenOverride = async () => {
    await fetch('/api/session/token', { method: 'DELETE' });
    setTokenMessage('Session token override cleared.');
    await refreshTokenStatus();
    await refreshAll();
  };

  const handleTestWebhook = async () => {
    setWebhookStatus(null);
    if (!settings.webhookUrl.trim()) {
      setWebhookStatus('Enter a webhook URL first.');
      return;
    }
    try {
      const res = await fetch('/api/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: settings.webhookUrl.trim(),
          payload: {
            event: 'ather_webhook_test',
            message: 'Test trigger from AtherPulse Dashboard',
            timestamp: new Date().toISOString(),
          },
        }),
      });
      const data = (await res.json()) as { ok: boolean; status?: number; error?: string };
      setWebhookStatus(
        data.ok
          ? `Test webhook delivered (HTTP ${data.status}).`
          : `Delivery failed: ${data.error || `HTTP ${data.status}`}`
      );
    } catch (err) {
      setWebhookStatus(err instanceof Error ? err.message : 'Webhook test failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Settings & Credentials</h1>
        <p className="text-xs text-zinc-400">
          Sign in with Ather Mobile + OTP, configure Rizta/450 battery pack parameters, tariffs, and webhooks.
        </p>
      </div>

      <AtherOtpLoginCard />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Battery & Cost Parameters */}
        <Card>
          <CardHeader>
            <CardTitle>Vehicle & Tariff Configuration</CardTitle>
            <CardDescription>
              Used for true range scaling, ₹ cost/km, petrol savings, and commute reserve
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-zinc-300 font-medium">Usable Battery Capacity (kWh)</label>
                <div className="flex gap-1.5">
                  {[
                    { cap: 2.9, label: '2.9 kWh (Rizta)' },
                    { cap: 3.7, label: '3.7 kWh (Rizta Z / 450X)' },
                  ].map((preset) => (
                    <button
                      key={preset.cap}
                      type="button"
                      onClick={() => updateSettings({ batteryCapacityKwh: preset.cap })}
                      className={`rounded px-2 py-0.5 text-[11px] border cursor-pointer ${
                        settings.batteryCapacityKwh === preset.cap
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-700 text-zinc-400'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <Input
                type="number"
                step="0.1"
                value={settings.batteryCapacityKwh}
                onChange={(e) =>
                  updateSettings({ batteryCapacityKwh: Number(e.target.value) || 3.7 })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Electricity Rate (₹/kWh)
                </label>
                <Input
                  type="number"
                  step="0.5"
                  value={settings.electricityRateInrPerKwh}
                  onChange={(e) =>
                    updateSettings({ electricityRateInrPerKwh: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Petrol Price (₹/L)
                </label>
                <Input
                  type="number"
                  step="0.5"
                  value={settings.petrolPriceInrPerLiter}
                  onChange={(e) =>
                    updateSettings({ petrolPriceInrPerLiter: Number(e.target.value) || 0 })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  ICE Mileage (km/L)
                </label>
                <Input
                  type="number"
                  value={settings.iceMileageKmPerLiter}
                  onChange={(e) =>
                    updateSettings({ iceMileageKmPerLiter: Number(e.target.value) || 45 })
                  }
                />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Daily Commute (km)
                </label>
                <Input
                  type="number"
                  value={settings.dailyCommuteKm}
                  onChange={(e) =>
                    updateSettings({ dailyCommuteKm: Number(e.target.value) || 20 })
                  }
                />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Reserve SoC (%)
                </label>
                <Input
                  type="number"
                  value={settings.reserveSocPercent}
                  onChange={(e) =>
                    updateSettings({ reserveSocPercent: Number(e.target.value) || 15 })
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Smart Charging & Polling Guardrails */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Webhook className="h-4 w-4 text-emerald-400" />
              Smart Charging & Polling Guardrails
            </CardTitle>
            <CardDescription>
              Automatic charge cutoff, smart-plug webhook, and rate-limit safe polling intervals
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium text-zinc-200">Auto-send Ather stop_charging</div>
                <div className="text-zinc-400">
                  Trigger Ather cloud stop command when target SoC is reached
                </div>
              </div>
              <Switch
                checked={settings.autoStopAtherCommand}
                onCheckedChange={(v) => updateSettings({ autoStopAtherCommand: v })}
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium text-zinc-200">Outgoing Smart-Plug Webhook</div>
                <div className="text-zinc-400">
                  POST to Home Assistant, Tasmota, or Telegram when cutoff hits
                </div>
              </div>
              <Switch
                checked={settings.webhookEnabled}
                onCheckedChange={(v) => updateSettings({ webhookEnabled: v })}
              />
            </div>

            <div className="flex gap-2">
              <Input
                value={settings.webhookUrl}
                onChange={(e) => updateSettings({ webhookUrl: e.target.value })}
                placeholder="https://homeassistant.local:8123/api/webhook/ather_stop"
              />
              <Button variant="secondary" size="md" onClick={() => void handleTestWebhook()}>
                <Send className="h-3.5 w-3.5" /> Test
              </Button>
            </div>
            {webhookStatus && (
              <div className="text-[11px] text-zinc-300">{webhookStatus}</div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-800/80">
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Charging Poll (sec)
                </label>
                <Input
                  type="number"
                  min={10}
                  value={settings.pollingIntervalChargingSec}
                  onChange={(e) =>
                    updateSettings({
                      pollingIntervalChargingSec: Math.max(10, Number(e.target.value) || 15),
                    })
                  }
                />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Idle Poll (sec)
                </label>
                <Input
                  type="number"
                  min={30}
                  value={settings.pollingIntervalIdleSec}
                  onChange={(e) =>
                    updateSettings({
                      pollingIntervalIdleSec: Math.max(30, Number(e.target.value) || 300),
                    })
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Encrypted Auth Token Manager */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-400" />
              Encrypted Session Token Override
            </CardTitle>
            <CardDescription>
              Paste a refreshed Firebase Bearer Token without restarting Next.js. Stored in an AES-256-GCM encrypted HTTP-only cookie.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {tokenHealth.hasEnvToken && <Badge variant="cyan">.env.local Active</Badge>}
            {tokenHealth.hasSessionOverride && (
              <Badge variant="emerald">
                <ShieldCheck className="h-3 w-3" /> Cookie Override Active
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveTokenOverride} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Ather Bearer Token (Firebase ID Token)
                </label>
                <Input
                  type="password"
                  value={bearerTokenInput}
                  onChange={(e) => setBearerTokenInput(e.target.value)}
                  placeholder="eyJhbGciOiJSUzI1NiIsImtpZCI6..."
                />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">
                  Scooter ID / VIN (optional)
                </label>
                <Input
                  value={scooterIdInput}
                  onChange={(e) => setScooterIdInput(e.target.value)}
                  placeholder="MYH450X..."
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" size="sm" disabled={!bearerTokenInput.trim()}>
                <Save className="h-3.5 w-3.5" /> Save Encrypted Override
              </Button>
              {tokenHealth.hasSessionOverride && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => void handleClearTokenOverride()}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear Cookie Override
                </Button>
              )}
              {tokenMessage && <span className="text-zinc-300">{tokenMessage}</span>}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
