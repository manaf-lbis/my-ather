'use client';

import React, { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Play,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useAther } from '@/components/AtherProvider';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { ATHER_ENDPOINT_REGISTRY } from '@/lib/ather/endpoints';

interface InspectorResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  url: string;
  mocked?: boolean;
  note?: string;
  error?: string;
  data: unknown;
}

export default function InspectorPage() {
  const { tokenHealth, snapshots, dedupedCount } = useAther();
  const endpoints = Object.values(ATHER_ENDPOINT_REGISTRY);

  const [mode, setMode] = useState<'registered' | 'custom'>('registered');
  const [selectedId, setSelectedId] = useState<string>(endpoints[0]?.id || 'liveTelemetry');
  const [customMethod, setCustomMethod] = useState<'GET' | 'POST'>('GET');
  const [customBase, setCustomBase] = useState<'rest' | 'telemetry' | 'firebase'>('telemetry');
  const [customPath, setCustomPath] = useState('/scooters/{scooterId}/telemetry');
  const [postBody, setPostBody] = useState('{\n  "command": "ping_vehicle"\n}');
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<InspectorResult | null>(null);
  const [copied, setCopied] = useState(false);

  const runRequest = async () => {
    setIsRunning(true);
    try {
      let res: Response;
      if (mode === 'registered') {
        const def = ATHER_ENDPOINT_REGISTRY[selectedId];
        if (def.method === 'POST') {
          res = await fetch('/api/ather/raw', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              endpointId: def.id,
              payload: def.sampleBody ?? {},
            }),
          });
        } else {
          res = await fetch(`/api/ather/raw?endpointId=${encodeURIComponent(def.id)}`, {
            cache: 'no-store',
          });
        }
      } else {
        if (customMethod === 'POST') {
          let parsedPayload: unknown = {};
          try {
            parsedPayload = postBody.trim() ? JSON.parse(postBody) : {};
          } catch {
            parsedPayload = { raw: postBody };
          }
          res = await fetch('/api/ather/raw', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              base: customBase,
              path: customPath,
              payload: parsedPayload,
            }),
          });
        } else {
          res = await fetch(
            `/api/ather/raw?base=${encodeURIComponent(customBase)}&path=${encodeURIComponent(customPath)}`,
            { cache: 'no-store' }
          );
        }
      }

      const data = (await res.json()) as InspectorResult;
      setResult(data);
    } catch (err) {
      setResult({
        ok: false,
        status: 500,
        latencyMs: 0,
        url: '',
        error: err instanceof Error ? err.message : 'Request failed',
        data: null,
      });
    } finally {
      setIsRunning(false);
    }
  };

  const formattedJson = result ? JSON.stringify(result.data, null, 2) : '';

  const handleCopy = async () => {
    if (!formattedJson) return;
    await navigator.clipboard.writeText(formattedJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!formattedJson) return;
    const blob = new Blob([formattedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ather-raw-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Raw API Inspector</h1>
          <p className="text-xs text-zinc-400">
            Test Ather private endpoints through the server-side proxy without exposing your token.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={tokenHealth.configured ? 'emerald' : 'amber'}>
            {tokenHealth.configured ? (
              <>
                <ShieldCheck className="h-3 w-3" /> Token Ready ({tokenHealth.scooterIdMasked})
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" /> Not Logged In
              </>
            )}
          </Badge>
          <Badge variant="cyan">
            <Database className="h-3 w-3" /> {snapshots.length} Snapshots ({dedupedCount} deduped)
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Request Builder */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Endpoint Runner</CardTitle>
            <CardDescription>Select a registered endpoint or test a custom path</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={mode === 'registered' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setMode('registered')}
              >
                Registered
              </Button>
              <Button
                variant={mode === 'custom' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setMode('custom')}
              >
                Custom Path
              </Button>
            </div>

            {mode === 'registered' ? (
              <div className="space-y-2">
                {endpoints.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => setSelectedId(ep.id)}
                    className={`w-full text-left rounded-lg border p-2.5 text-xs transition-colors cursor-pointer ${
                      selectedId === ep.id
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-zinc-800 bg-zinc-950/60 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-100">{ep.label}</span>
                      <Badge variant={ep.method === 'POST' ? 'amber' : 'cyan'}>
                        {ep.method}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-1 font-mono truncate">
                      [{ep.base}] {ep.pathTemplate}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-zinc-400 block mb-1">Method</label>
                    <select
                      value={customMethod}
                      onChange={(e) => setCustomMethod(e.target.value as 'GET' | 'POST')}
                      className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1">Base URL</label>
                    <select
                      value={customBase}
                      onChange={(e) =>
                        setCustomBase(e.target.value as 'rest' | 'telemetry' | 'firebase')
                      }
                      className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                    >
                      <option value="telemetry">telemetry</option>
                      <option value="rest">rest</option>
                      <option value="firebase">firebase</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-zinc-400 block mb-1">Path Template</label>
                  <Input
                    value={customPath}
                    onChange={(e) => setCustomPath(e.target.value)}
                    placeholder="/scooters/{scooterId}/telemetry"
                    className="font-mono text-xs"
                  />
                </div>

                {customMethod === 'POST' && (
                  <div>
                    <label className="text-zinc-400 block mb-1">JSON Body</label>
                    <textarea
                      rows={4}
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            <Button
              variant="primary"
              className="w-full"
              onClick={() => void runRequest()}
              disabled={isRunning}
            >
              <Play className="h-3.5 w-3.5" />
              {isRunning ? 'Executing Proxy Call…' : 'Send Request via Proxy'}
            </Button>
          </CardContent>
        </Card>

        {/* Response Viewer */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-emerald-400" />
                Raw JSON Response
              </CardTitle>
              <CardDescription className="font-mono truncate max-w-md">
                {result?.url || 'Run an endpoint to inspect its raw JSON structure'}
              </CardDescription>
            </div>

            {result && (
              <div className="flex items-center gap-2">
                <Badge variant={result.ok ? 'emerald' : 'red'}>HTTP {result.status}</Badge>
                <Badge variant="default">{result.latencyMs} ms</Badge>
                <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
                <Button variant="secondary" size="sm" onClick={handleDownload}>
                  <Download className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {result?.note && (
              <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {result.note}
              </div>
            )}
            {result?.error && (
              <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {result.error}
              </div>
            )}
            <pre className="max-h-[520px] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs text-emerald-300/90 leading-relaxed">
              {result ? formattedJson : '// Response payload will appear here'}
            </pre>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
