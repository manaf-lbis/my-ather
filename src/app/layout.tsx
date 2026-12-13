import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { AtherProvider } from '@/components/AtherProvider';
import { AppShell } from '@/components/AppShell';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'AtherPulse — Telemetry, Ride Analytics & Smart Charging',
  description:
    'Full-stack Ather scooter telemetry, ride efficiency analytics, and smart charging dashboard.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-zinc-950 text-zinc-100">
        <AtherProvider>
          <AppShell>{children}</AppShell>
        </AtherProvider>
      </body>
    </html>
  );
}
