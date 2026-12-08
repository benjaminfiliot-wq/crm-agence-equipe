'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/** The sign-in form itself. Only ever rendered when a password actually
    exists — app/login/page.tsx redirects away when one does not. */
export function LoginForm({ brandName }: { brandName: string }) {
  const login = useLogin();
  return <LoginClassic {...login} brandName={brandName} />;
}

/** Sign-in state and submit, shared by both trees of /login (GladOS: components/login/LoginG.tsx).
 *  With an identifiant it signs a CRM account in (lib/comptes.ts); left empty, the operator password. */
export function useLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [identifiant, setIdentifiant] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(identifiant.trim() ? { identifiant: identifiant.trim(), password } : { password }),
      });
      if (res.ok) {
        const ok = (await res.json().catch(() => null)) as { doitChanger?: boolean } | null;
        // A generated initial password must be replaced before anything else.
        router.replace(ok?.doitChanger ? '/compte/mot-de-passe' : params.get('next') || '/');
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? 'connexion impossible');
    } catch {
      setError('serveur injoignable');
    } finally {
      setBusy(false);
    }
  };
  return { identifiant, setIdentifiant, password, setPassword, error, busy, submit };
}

function LoginClassic({ brandName, identifiant, setIdentifiant, password, setPassword, error, busy, submit }: ReturnType<typeof useLogin> & { brandName: string }) {
  return (
    <div className="grid min-h-[70vh] place-items-center">
      <form onSubmit={submit} className="w-full max-w-[340px]">
        <div className="mb-1 flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent)' }} />
          <span className="text-[15px] font-medium">{brandName}</span>
        </div>
        <p className="mb-5 text-[12.5px] text-os-dim">CRM de l’agence · connectez-vous pour continuer</p>

        <input
          type="text"
          value={identifiant}
          onChange={(e) => setIdentifiant(e.target.value)}
          placeholder="Identifiant"
          autoFocus
          autoComplete="username"
          className="mb-2.5 w-full rounded-[9px] border border-os-border bg-os-surface px-3.5 py-2.5 text-[13px] text-os-text outline-none transition-colors focus:border-[var(--accent-line)]"
          style={{ caretColor: 'var(--accent)' }}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mot de passe"
          autoComplete="current-password"
          className="w-full rounded-[9px] border border-os-border bg-os-surface px-3.5 py-2.5 text-[13px] text-os-text outline-none transition-colors focus:border-[var(--accent-line)]"
          style={{ caretColor: 'var(--accent)' }}
        />

        {error && (
          <div className="mt-2.5 flex items-center gap-2 text-[12px]" style={{ color: 'var(--err)' }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--err)' }} />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || password.length === 0}
          className="c-btn c-btn-primary mt-4 w-full justify-center py-2.5 text-[13px] disabled:opacity-40"
        >
          {busy ? 'Vérification…' : 'Se connecter'}
        </button>

        <p className="mt-5 text-[11px] leading-relaxed text-os-dim">
          Comptes créés par l’admin ; mots de passe hachés hors du dépôt. Laissez l’identifiant vide pour le mot de
          passe opérateur d’origine de {brandName}.
        </p>
      </form>
    </div>
  );
}
