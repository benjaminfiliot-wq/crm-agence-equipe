'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** Envoi JSON vers une route /api/agence/* puis rafraîchissement de la page serveur. */
export function useEnvoi() {
  const router = useRouter();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const envoyer = async (url: string, method: 'POST' | 'PATCH', body: unknown): Promise<Record<string, unknown> | null> => {
    setOccupe(true);
    setErreur(null);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        setErreur(typeof data?.error === 'string' ? data.error : `refusé (${res.status})`);
        return null;
      }
      router.refresh();
      return data ?? {};
    } catch {
      setErreur('serveur injoignable');
      return null;
    } finally {
      setOccupe(false);
    }
  };
  return { envoyer, occupe, erreur };
}
