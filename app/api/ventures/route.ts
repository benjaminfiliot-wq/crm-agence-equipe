import { NextResponse } from 'next/server';
import { readVentures } from '@/lib/ventures-store';
import { gardeAdmin } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const refus = gardeAdmin(undefined);
  if (refus) return refus;
  return NextResponse.json({ ventures: readVentures() });
}
