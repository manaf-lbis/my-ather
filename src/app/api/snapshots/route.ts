import { NextResponse } from 'next/server';
import { readSnapshots } from '@/lib/ather/snapshots';

export async function GET() {
  const data = await readSnapshots();
  return NextResponse.json(data);
}
