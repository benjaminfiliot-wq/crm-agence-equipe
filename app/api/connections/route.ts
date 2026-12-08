import { NextResponse } from 'next/server';
import { allConnectorStatuses } from '@/lib/connectors';
import { gardeAdmin } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

/** Always a check made now (and it refreshes what the pages render from, lib/swr.ts). */
export async function GET() {
  const refus = gardeAdmin(undefined, 'configuration'); // CRM : admin seulement (lib/agence/session.ts)
  if (refus) return refus;
  const connections = await allConnectorStatuses({ fresh: true });
  return NextResponse.json({ connections });
}
