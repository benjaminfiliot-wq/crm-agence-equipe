'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { OsMark, Pressable } from '@/components/legacy';
import { useLogin } from '@/components/LoginForm';

/**
 * /login under Bennett Legacy (founderos-ui pages/login.md): one centred
 * 380px card on the Legacy ground, no shell. Same submit and endpoint as the
 * Classic and GladOS trees (useLogin, /api/auth/login); `<form>` keeps Enter.
 */
function Frame({ brandName, title, children }: { brandName: string; title: string; children: ReactNode }) {
  const [host, setHost] = useState('');
  useEffect(() => setHost(window.location.host), []);
  return (
    <main data-l="Login" className="l-login">
      <div className="l-login-head l-rise">
        <OsMark size={40} />
        <div className="l-eyebrow">{'// CRM DE L’AGENCE'}</div>
        <h1 className="l-login-title">{title}</h1>
      </div>
      <section data-l="SlabCard" className="l-card l-login-card l-rise" aria-label={`${brandName} connexion`}>
        {children}
      </section>
      <p className="l-login-foot">
        {brandName}
        {host ? ` · ${host}` : ''}
      </p>
    </main>
  );
}

export function LoginFormL({ brandName }: { brandName: string }) {
  const { identifiant, setIdentifiant, password, setPassword, error, busy, submit } = useLogin();
  return (
    <Frame brandName={brandName} title="Connexion">
      <form onSubmit={submit} className="l-login-form">
        <label htmlFor="login-identifiant" className="l-login-label">
          Identifiant
        </label>
        <input
          id="login-identifiant"
          type="text"
          value={identifiant}
          onChange={(e) => setIdentifiant(e.target.value)}
          autoFocus
          autoComplete="username"
          className="l-login-input"
        />
        <label htmlFor="login-password" className="l-login-label">
          Mot de passe
        </label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          aria-invalid={Boolean(error)}
          className="l-login-input"
        />
        <Pressable tone="primary" type="submit" disabled={busy || password.length === 0} className="l-login-submit" title={password.length === 0 ? 'Saisissez d’abord le mot de passe' : undefined}>
          {busy ? 'Connexion' : 'Se connecter'} <ArrowRight size={13} strokeWidth={2} aria-hidden />
        </Pressable>
        {error && (
          <p role="alert" className="l-login-error">
            {error}
          </p>
        )}
      </form>
      <p className="l-login-note">
        Comptes créés par l’admin, mots de passe hachés hors du dépôt ; le mot de passe initial se change à la première connexion. Identifiant vide : mot de passe opérateur d’origine de {brandName}.
      </p>
    </Frame>
  );
}

export function NoPasswordL({ brandName }: { brandName: string }) {
  return (
    <Frame brandName={brandName} title="Aucun compte">
      <p className="l-login-note">Rien n’est verrouillé : aucun compte ni mot de passe n’existe, la console n’est ouverte que sur cette machine. Créez les comptes avec « npm run comptes:init ».</p>
      <div className="l-login-actions">
        <Pressable tone="primary" href="/">
          Ouvrir {brandName}
        </Pressable>
        <Pressable tone="secondary" href="/setup#security">
          Réglages
        </Pressable>
      </div>
    </Frame>
  );
}
