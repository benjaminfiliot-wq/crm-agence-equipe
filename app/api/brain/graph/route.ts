import { NextResponse } from 'next/server';
import { readStoreNotes } from '@/lib/connectors/gbrain';
import { buildBrainGraph } from '@/lib/brain-graph';
import { BrainGraphSchema } from '@/lib/schemas';
import { gardeAdmin } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const refus = gardeAdmin(undefined);
  if (refus) return refus;
  const graph = buildBrainGraph(readStoreNotes());
  return NextResponse.json(BrainGraphSchema.parse(graph));
}
