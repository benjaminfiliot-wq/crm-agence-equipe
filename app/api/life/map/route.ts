import { NextResponse } from 'next/server';
import { buildLifeMap } from '@/lib/life-map';
import { LifeMapSchema } from '@/lib/schemas';
import { gardeAdmin } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const refus = gardeAdmin(undefined);
  if (refus) return refus;
  return NextResponse.json(LifeMapSchema.parse(buildLifeMap()));
}
