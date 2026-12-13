'use client';

import React, { useState } from 'react';
import { KeyRound, LogOut, Phone, ShieldCheck } from 'lucide-react';
import { useAther } from './AtherProvider';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from './ui/primitives';

export function AtherOtpLoginCard() {
  const { tokenHealth, refreshTokenStatus, refreshAll } = useAther();

  const [contactNo, setContactNo] = useState('');
  const [otp, setOtp] = useState('');
  const [scooterId, setScooterId] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverResponse, setServerResponse] = useState<unknown>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          contactNo: contactNo.trim(),
          countryCode: 'IN',
        }),
      });
      const data = await res.json();
      setServerResponse(data);
      if (!data.ok) {
        const rawText = typeof data?.data?.rawText === 'string' ? data.data.rawText : '';
        if (data.status === 403 && rawText.includes('Cloudflare')) {
          setErrorMsg(
            'Cloudflare on ather.io blocked this cloud server IP (HTTP 403). Use your local app (http://localhost:3001/login) from your Indian residential IP to sign in.'
          );
        } else {
          setErrorMsg(data.error || `Failed to send OTP (HTTP ${data.status})`);
        }
      } else {
        setOtpSent(true);
        setStatusMsg(`OTP sent (HTTP ${data.status}).`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          contactNo: contactNo.trim(),
          otp: otp.trim(),
          scooterId: scooterId.trim() || undefined,
          countryCode: 'IN',
        }),
      });
      const data = await res.json();
      setServerResponse(data);
      if (!data.ok) {
        setErrorMsg(data.error || `OTP verification failed (HTTP ${data.status})`);
      } else {
        setStatusMsg(
          data.scooterId
            ? `Logged in! Linked Scooter ID: ${data.scooterId}`
            : 'Logged in! Enter your Scooter ID in Settings if not auto-detected.'
        );
        setOtp('');
        setOtpSent(false);
        await refreshTokenStatus();
        await refreshAll();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/session/token', { method: 'DELETE' });
    setOtpSent(false);
    setStatusMsg('Session cleared.');
    setErrorMsg(null);
    setServerResponse(null);
    await refreshTokenStatus();
    await refreshAll();
  };

  return (
    <Card className="border-emerald-500/25">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-emerald-400" />
            Ather Mobile + OTP Login
          </CardTitle>
          <CardDescription>
            Authenticates directly via Ather Cerberus API (`cerberus.ather.io/auth/v2`)
          </CardDescription>
        </div>
        {tokenHealth.configured ? (
          <div className="flex items-center gap-2">
            <Badge variant="emerald">
              <ShieldCheck className="h-3 w-3" /> Connected ({tokenHealth.scooterIdMasked})
            </Badge>
            <Button variant="ghost" size="sm" onClick={() => void handleLogout()}>
              <LogOut className="h-3.5 w-3.5" /> Logout
            </Button>
          </div>
        ) : (
          <Badge variant="amber">Not Logged In</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        {!otpSent ? (
          <form onSubmit={handleSendOtp} className="flex flex-col sm:flex-row gap-2">
            <Input
              type="tel"
              value={contactNo}
              onChange={(e) => setContactNo(e.target.value)}
              placeholder="10-digit Ather mobile number (e.g. 9876543210)"
              required
              className="flex-1"
            />
            <Button type="submit" variant="primary" disabled={isSubmitting || !contactNo.trim()}>
              {isSubmitting ? 'Sending OTP…' : 'Send OTP'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter OTP from SMS / WhatsApp"
                required
              />
              <Input
                type="text"
                value={scooterId}
                onChange={(e) => setScooterId(e.target.value)}
                placeholder="Scooter ID / VIN (optional, auto-detected)"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" variant="primary" disabled={isSubmitting || !otp.trim()}>
                <KeyRound className="h-3.5 w-3.5" />
                {isSubmitting ? 'Verifying…' : 'Verify OTP & Connect'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOtpSent(false);
                  setOtp('');
                }}
              >
                Change Number
              </Button>
            </div>
          </form>
        )}

        {statusMsg && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-200">
            {errorMsg}
          </div>
        )}

        {serverResponse !== null && (
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-zinc-400">
              Ather Server Response:
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-cyan-300/90">
              {JSON.stringify(serverResponse, null, 2)}
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
