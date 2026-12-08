import { NextResponse } from 'next/server';
import { getDb } from '@/lib/data';
import { gardeAdmin } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const refus = gardeAdmin(undefined);
  if (refus) return refus;
  const db = getDb();
  return NextResponse.json({ departments: db.departments.all() });
}
