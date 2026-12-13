'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, BatteryCharging } from 'lucide-react';
import { AtherOtpLoginCard } from '@/components/AtherOtpLoginCard';
import { useAther } from '@/components/AtherProvider';
import { Button } from '@/components/ui/primitives';

export default function LoginPage() {
  const { tokenHealth } = useAther();
  const router = useRouter();

  useEffect(() => {
    if (tokenHealth.configured) {
      const timer = setTimeout(() => {
        router.push('/');
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, [tokenHealth.configured, router]);

  return (
    <div className="mx-auto max-w-lg py-8 space-y-6">
      <div className="flex flex-col items-center text-center space-y-2">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
          <BatteryCharging className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Sign in to AtherPulse</h1>
        <p className="text-xs text-zinc-400">
          Log in with your Ather-registered mobile number and OTP to connect your Rizta or 450 scooter.
        </p>
      </div>

      <AtherOtpLoginCard />

      {tokenHealth.configured && (
        <div className="flex justify-center">
          <Button variant="primary" onClick={() => router.push('/')}>
            Open Dashboard <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
