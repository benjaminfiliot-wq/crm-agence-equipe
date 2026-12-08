import { NextResponse } from 'next/server';
import { createGBrainProvider } from '@/lib/connectors/gbrain';
import { BrainOverviewSchema } from '@/lib/schemas';
import { gardeAdmin } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const refus = gardeAdmin(undefined);
  if (refus) return refus;
  const overview = await createGBrainProvider().overview();
  return NextResponse.json(BrainOverviewSchema.parse(overview));
}
