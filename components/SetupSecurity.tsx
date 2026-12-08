'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LogOut, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';

type Mode = 'idle' | 'set' | 'change' | 'rotate' | 'remove';

const COPY: Record<Exclude<Mode, 'idle'>, { title: string; button: string; needsCurrent: boolean; needsNew: boolean }> = {
  set: { title: 'Définir le mot de passe opérateur', button: 'Définir le mot de passe', needsCurrent: false, needsNew: true },
  change: { title: 'Changer le mot de passe opérateur', button: 'Changer le mot de passe', needsCurrent: true, needsNew: true },
  rotate: { title: 'Déconnecter tous les autres appareils', button: 'Déconnecter les autres', needsCurrent: true, needsNew: false },
  remove: { title: 'Supprimer le mot de passe', button: 'Supprimer le mot de passe', needsCurrent: true, needsNew: false },
};

/**
 * The password manager on /setup. One card, two states:
 *   no password → the OS is open on this machine only; offer Set password.
 *   password    → offer Change, Sign out others (rotate the session), Remove.
 * Every write goes through /api/auth/password, which re-checks the current
 * password itself. The hash lands in .env.local on the host, never in git.
 */
export function SetupSecurity({ configured }: { configured: boolean }) {
  const { mode, current, setCurrent, next, setNext, confirm, setConfirm, busy, error, notice, open, close, submit, spec } = usePasswordForm();
  return (
    <SecurityClassic
      {...{ configured, mode, current, setCurrent, next, setNext, confirm, setConfirm, busy, error, notice, open, close, submit, spec }}
    />
  );
}

/** Password form state and submit, shared by both trees of /setup (GladOS: components/setup/SetupG.tsx). */
export function usePasswordForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('idle');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const open = (m: Exclude<Mode, 'idle'>) => {
    setMode(m);
    setCurrent('');
    setNext('');
    setConfirm('');
    setError('');
    setNotice('');
  };

  const close = () => {
    setMode('idle');
    setError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'idle') return;
    const spec = COPY[mode];
    if (spec.needsNew && next !== confirm) {
      setError('les deux nouveaux mots de passe ne correspondent pas');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body =
        mode === 'set'
          ? { action: 'set', password: next }
          : mode === 'change'
            ? { action: 'change', current, password: next }
            : { action: mode, current };
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "l'enregistrement a échoué");
        return;
      }
      setNotice(
        mode === 'set'
          ? 'Mot de passe défini. La connexion est désormais exigée sur chaque appareil.'
          : mode === 'change'
            ? 'Mot de passe changé. Tous les autres appareils ont été déconnectés.'
            : mode === 'rotate'
              ? 'Tous les autres appareils ont été déconnectés.'
              : 'Mot de passe supprimé. Le CRM n’est ouvert que sur cette machine.',
      );
      setMode('idle');
      router.refresh();
    } catch {
      setError('serveur injoignable');
    } finally {
      setBusy(false);
    }
  };

  const spec = mode === 'idle' ? null : COPY[mode];
  return { mode, current, setCurrent, next, setNext, confirm, setConfirm, busy, error, notice, open, close, submit, spec };
}

type PasswordForm = ReturnType<typeof usePasswordForm>;

function SecurityClassic({
  configured, mode, current, setCurrent, next, setNext, confirm, setConfirm, busy, error, notice, open, close, submit, spec,
}: PasswordForm & { configured: boolean }) {
  const field =
    'w-full rounded-md-t border border-os-border bg-os-bg px-3 py-1.5 font-mono text-[12px] outline-none focus:border-os-border-strong';

  return (
    <div id="security" className="scroll-mt-24 rounded-lg-t border border-os-border bg-os-surface px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        {configured ? (
          <ShieldCheck size={16} strokeWidth={1.8} className="shrink-0 text-os-accent" />
        ) : (
          <ShieldOff size={16} strokeWidth={1.8} className="shrink-0 text-os-dim" />
        )}
        <span className="text-[13.5px] font-medium">Mot de passe opérateur</span>
        <span className="glass-chip inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] text-os-muted">
          <span className={configured ? 'dot ok' : 'dot warn'} /> {configured ? 'Mot de passe défini' : 'Non configuré'}
        </span>
        {mode === 'idle' && (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {configured ? (
              <>
                <button onClick={() => open('change')} className="c-btn h-auto px-3 py-1 text-[11.5px]">
                  <KeyRound size={12} strokeWidth={1.8} /> Changer
                </button>
                <button onClick={() => open('rotate')} className="c-btn h-auto px-3 py-1 text-[11.5px]">
                  <LogOut size={12} strokeWidth={1.8} /> Déconnecter les autres
                </button>
                <button onClick={() => open('remove')} className="c-btn h-auto px-3 py-1 text-[11.5px]">
                  <Trash2 size={12} strokeWidth={1.8} /> Supprimer
                </button>
              </>
            ) : (
              <button onClick={() => open('set')} className="c-btn c-btn-primary h-auto px-3.5 py-1.5 text-[12px]">
                Définir le mot de passe
              </button>
            )}
          </span>
        )}
      </div>

      <p className="mt-1.5 pl-[28px] text-[12.5px] leading-relaxed text-os-muted [overflow-wrap:anywhere]">
        {configured
          ? 'Chaque page et chaque route d’API demande ce mot de passe. Il est stocké sous forme de hash scrypt dans .env.local sur cet hôte, jamais dans git. Mot de passe oublié : supprimez la ligne GLADOS_PASSWORD_HASH de .env.local, redémarrez, puis définissez-en un nouveau ici.'
          : 'Pas encore de mot de passe : le CRM ne répond que sur cette machine, le serveur refuse d’écouter sur toute autre adresse tant qu’il n’en existe pas. Définissez un mot de passe pour vous connecter depuis d’autres appareils de votre réseau.'}
      </p>

      {notice && (
        <p className="mt-2 flex items-center gap-2 pl-[28px] text-[12px] text-os-muted">
          <span className="dot ok" /> {notice}
        </p>
      )}

      {spec && (
        <form onSubmit={submit} className="mt-4 max-w-[420px] space-y-2.5 pl-[28px]">
          <div className="text-[12.5px] font-medium">{spec.title}</div>
          {spec.needsCurrent && (
            <input
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              placeholder="Mot de passe actuel"
              autoComplete="current-password"
              autoFocus
              className={field}
            />
          )}
          {spec.needsNew && (
            <>
              <input
                type="password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder="Nouveau mot de passe (8 caractères minimum)"
                autoComplete="new-password"
                autoFocus={!spec.needsCurrent}
                className={field}
              />
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Répéter le nouveau mot de passe"
                autoComplete="new-password"
                className={field}
              />
            </>
          )}
          {mode === 'remove' && (
            <p className="text-[12px] text-os-dim">
              Le supprimer déconnecte cet appareil et remet le CRM en accès local uniquement, jusqu’à ce qu’un nouveau mot de passe soit défini.
            </p>
          )}
          {error && (
            <p className="flex items-center gap-2 text-[12px] text-os-muted">
              <span className="dot err" /> {error}
            </p>
          )}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={busy || (spec.needsCurrent && !current) || (spec.needsNew && (!next || !confirm))}
              className="c-btn c-btn-primary h-auto px-3.5 py-1.5 text-[12px] disabled:opacity-40"
            >
              {busy ? 'Enregistrement…' : spec.button}
            </button>
            <button type="button" onClick={close} className="text-[11.5px] text-os-dim transition-colors hover:text-os-text">
              annuler
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
