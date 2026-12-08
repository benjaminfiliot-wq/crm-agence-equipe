import { NextResponse } from 'next/server';
import { gatherCommsFeed } from '@/lib/comms-feed';
import { gardeAdmin } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const refus = gardeAdmin(undefined);
  if (refus) return refus;
  const feed = await gatherCommsFeed();
  return NextResponse.json({ feed });
}
