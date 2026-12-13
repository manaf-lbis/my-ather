'use client';

import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Search, X } from 'lucide-react';
import { useAther } from '@/components/AtherProvider';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '@/components/ui/primitives';
import type { RideRecord } from '@/types/ather';

type SortKey = 'startTime' | 'distanceKm' | 'avgSpeedKmh' | 'efficiencyWhKm';

export default function RidesPage() {
  const { rides } = useAther();
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('startTime');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedRide, setSelectedRide] = useState<RideRecord | null>(null);

  const filteredRides = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rides.filter((r) => {
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.dominantMode.toLowerCase().includes(q) ||
        (r.startLocationName || '').toLowerCase().includes(q) ||
        (r.endLocationName || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const av = sortKey === 'startTime' ? new Date(a.startTime).getTime() : a[sortKey];
      const bv = sortKey === 'startTime' ? new Date(b.startTime).getTime() : b[sortKey];
      return sortAsc ? av - bv : bv - av;
    });
  }, [rides, query, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((prev) => !prev);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Trip Logs</h1>
          <p className="text-xs text-zinc-400">
            Searchable, sortable ride history from Ather Cloud.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search location or mode…"
            className="pl-9"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className={selectedRide ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <CardHeader>
            <CardTitle>{filteredRides.length} Trips</CardTitle>
            <CardDescription>Click any row to view detailed energy & speed breakdown</CardDescription>
          </CardHeader>
          <CardContent>
            {filteredRides.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">
                No rides loaded yet. Sign in with your Ather mobile number and OTP to fetch trip history.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('startTime')}
                          className="inline-flex items-center gap-1 hover:text-zinc-100 cursor-pointer"
                        >
                          Date <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="py-2 pr-3">Route</th>
                      <th className="py-2 pr-3">Mode</th>
                      <th className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('distanceKm')}
                          className="inline-flex items-center gap-1 hover:text-zinc-100 cursor-pointer"
                        >
                          Dist <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('avgSpeedKmh')}
                          className="inline-flex items-center gap-1 hover:text-zinc-100 cursor-pointer"
                        >
                          Avg Speed <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="py-2">
                        <button
                          type="button"
                          onClick={() => toggleSort('efficiencyWhKm')}
                          className="inline-flex items-center gap-1 hover:text-zinc-100 cursor-pointer"
                        >
                          Wh/km <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredRides.map((ride) => {
                      const isSelected = selectedRide?.id === ride.id;
                      return (
                        <tr
                          key={ride.id}
                          onClick={() => setSelectedRide(ride)}
                          className={
                            isSelected
                              ? 'bg-emerald-500/10 cursor-pointer'
                              : 'hover:bg-zinc-800/40 cursor-pointer'
                          }
                        >
                          <td className="py-2.5 pr-3 whitespace-nowrap text-zinc-300">
                            {new Date(ride.startTime).toLocaleDateString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-2.5 pr-3 text-zinc-200">
                            {ride.startLocationName || 'Trip'} →{' '}
                            {ride.endLocationName || ride.id}
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge variant="default">{ride.dominantMode}</Badge>
                          </td>
                          <td className="py-2.5 pr-3 font-mono">{ride.distanceKm} km</td>
                          <td className="py-2.5 pr-3 font-mono">{ride.avgSpeedKmh} km/h</td>
                          <td className="py-2.5 font-mono">
                            <Badge variant={ride.efficiencyWhKm > 34 ? 'amber' : 'emerald'}>
                              {ride.efficiencyWhKm} Wh/km
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {selectedRide && (
          <Card className="h-fit sticky top-20">
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle>Trip Detail</CardTitle>
                <CardDescription>
                  {selectedRide.startLocationName || 'Start'} →{' '}
                  {selectedRide.endLocationName || 'End'}
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedRide(null)}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-zinc-500">Distance / Time</div>
                <div className="font-semibold text-zinc-100 mt-0.5">
                  {selectedRide.distanceKm} km · {selectedRide.durationMinutes}m
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-zinc-500">Energy Used</div>
                <div className="font-semibold text-zinc-100 mt-0.5">
                  {selectedRide.energyConsumedWh} Wh ({selectedRide.efficiencyWhKm} Wh/km)
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-zinc-500">Avg / Top Speed</div>
                <div className="font-semibold text-zinc-100 mt-0.5">
                  {selectedRide.avgSpeedKmh} / {selectedRide.topSpeedKmh} km/h
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-zinc-500">SoC Consumed</div>
                <div className="font-semibold text-zinc-100 mt-0.5">
                  {selectedRide.startSoc}% → {selectedRide.endSoc}%
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
