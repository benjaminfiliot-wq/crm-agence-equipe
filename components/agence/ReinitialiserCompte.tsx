'use client';

import { useState } from 'react';

/** Réinitialise le mot de passe d'un compte ; le mot de passe temporaire s'affiche une seule fois, ici. */
export function ReinitialiserCompte({ identifiant }: { identifiant: string }) {
  const [tmp, setTmp] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (tmp) return <span className="font-mono text-[11.5px]" title="À transmettre de vive voix ; il devra être changé à la connexion">{tmp}</span>;
  return (
    <span>
      <button
        type="button"
        className="cf-btn"
        onClick={async () => {
          if (!window.confirm(`Réinitialiser le mot de passe de ${identifiant} ? Ses sessions seront fermées.`)) return;
          const res = await fetch('/api/comptes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reinitialiser', identifiant }) });
          const body = (await res.json().catch(() => null)) as { temporaire?: string; error?: string } | null;
          if (res.ok && body?.temporaire) setTmp(body.temporaire);
          else setErr(body?.error ?? `refusé (${res.status})`);
        }}
      >
        Réinitialiser
      </button>
      {err && <span className="ml-2 text-[11px]" style={{ color: 'var(--err)' }}>{err}</span>}
    </span>
  );
}
