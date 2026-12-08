'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import { BRAND } from '@/lib/brand';
import { GButton } from '@/components/g';
import type { UiStyle } from '@/lib/appearance';
import { useUiStyle } from '@/lib/use-ui-style';
import { LegacyTopbarMark } from '@/components/legacy/Shell';

const SEGMENT_LABELS: Record<string, string> = {
  '': 'aujourd’hui',
  prospection: 'prospection',
  appels: 'appels',
  inbox: 'boîte de réception',
  entreprises: 'entreprises',
  contacts: 'contacts',
  opportunites: 'opportunités',
  funnel: 'funnel',
  rdv: 'rendez-vous',
  offres: 'offres',
  projets: 'projets',
  tasks: 'tâches',
  clients: 'clients',
  agents: 'agents',
  equipe: 'équipe',
  journal: 'journal',
  finances: 'finances',
  integrations: 'intégrations',
  connaissances: 'connaissances',
  knowledge: 'graphe',
  org: 'organigramme',
  setup: 'réglages',
  compte: 'compte',
};

export function openPalette() {
  window.dispatchEvent(new CustomEvent('glados:palette'));
}

export function Topbar({ ui = 'classic' }: { ui?: UiStyle } = {}) {
  const g = useUiStyle(ui) === 'glados';
  const legacy = useUiStyle(ui) === 'legacy';
  const pathname = usePathname();
  const segment = pathname.split('/')[1] ?? '';
  const here = SEGMENT_LABELS[segment] ?? segment;
  // GladOS: the bar has no edge at rest; a --g-line shadow appears once the page scrolls (S00 §5.5)
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!g) return;
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [g]);

  if (g) {
    // GTopbar (S00 §5.5): sans breadcrumb, kit icon buttons, no AdPilot accent override (C30)
    return (
      <div className="os-topbar g-topbar" data-g="GTopbar" data-scrolled={scrolled || undefined}>
        <div className="g-crumb">
          <span>{BRAND.name.toLowerCase()}</span>
          <span aria-hidden className="g-crumb-sep">
            /
          </span>
          <span className="g-crumb-here">{here}</span>
        </div>
        <div className="g-topbar-actions">
          <GButton variant="icon" onClick={openPalette} title="Palette de commandes (Ctrl+K)" aria-label="Ouvrir la palette de commandes">
            <Search size={16} strokeWidth={1.6} aria-hidden />
          </GButton>
        </div>
      </div>
    );
  }

  return (
    <div
      className="os-topbar sticky top-0 z-30 flex h-[52px] shrink-0 items-center gap-5 border-b border-os-border px-6"
      // AdPilot's chrome follows the page accent through theme tokens
      // (.os-topbar[data-route='adpilot'] in app/globals.css, SPEC G1).
      data-route={pathname.startsWith('/adpilot') ? 'adpilot' : undefined}
    >
      <div className="flex items-center gap-[7px] whitespace-nowrap font-mono text-[12.5px] tracking-[0.04em] text-os-dim">
        <span>{BRAND.name.toLowerCase()}</span>
        <span className="opacity-45">/</span>
        <span className="text-os-text">{here}</span>
      </div>
      <div className="ml-auto flex items-center gap-2.5">
        <button
          onClick={openPalette}
          title="Palette de commandes (Ctrl+K)"
          className="grid h-[30px] w-[30px] place-items-center rounded-sm-t border border-os-border-strong bg-os-surface2 text-os-muted transition-colors hover:bg-os-surface3 hover:text-os-text"
        >
          <Search className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>
        {/* Bennett Legacy: the brand mark in the corner, as FounderOS's topbar (L0.4 shell rules) */}
        {legacy && <LegacyTopbarMark />}
      </div>
    </div>
  );
}
