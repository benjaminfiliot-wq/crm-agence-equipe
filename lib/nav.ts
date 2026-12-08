/**
 * Single source of truth for the app's primary navigation (SPEC S12). The
 * Sidebar renders NAV_GROUPS in order, the CommandPalette's digit shortcuts
 * and view commands derive from the same items, and every "which item is
 * active" question goes through activeHref(). Nothing else may hand-write a
 * list of views, so the sidebar, the palette, the Blueprint and the Wizard's
 * screen title can never drift apart.
 *
 * Grouped by what the agency is doing, not by how it is built: command
 * (untitled), Ventes, Livraison, Pilotage, Connaissances, Système.
 */
import {
  Home,
  MessageSquare,
  Users,
  ListChecks,
  Brain,
  Wallet,
  Filter,
  Handshake,
  Plug,
  Wrench,
  Waypoints,
  Wand2,
  Briefcase,
  PhoneCall,
  Building2,
  Contact,
  CalendarDays,
  Package,
  FolderKanban,
  BookOpenCheck,
  History,
  PhoneOutgoing,
  UsersRound,
  ClipboardCheck,
  type LucideIcon,
} from 'lucide-react';

/** The one Wizard glyph (S08 FR-1, SPEC §5 C31): the nav item, the dock
 *  launcher and the topbar all read it from here. */
export const WizardIcon = Wand2;

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** ⌘K search terms (the label and the group title are searched as well). */
  keywords: string;
  /** Extra path prefixes that highlight this item (activeHref). */
  match?: string[];
  /** G1 class hook: the active pill reads the per-theme --adpilot-accent* tokens. */
  accent?: 'adpilot';
};

export type NavGroupId = 'command' | 'revenue' | 'growth' | 'workforce' | 'knowledge' | 'system';

export type NavGroup = {
  id: NavGroupId;
  /** null = no heading and no divider above the group (the command group). */
  title: string | null;
  /** Accessible group name; equals title except for the untitled top group. */
  label: string;
  items: NavItem[];
};

/**
 * CRM de l'agence  : les modules de FounderOS gardés et adaptés,
 * en français. Retirés de la navigation (leurs pages et données restent, l'admin
 * les atteint encore par l'URL ; le rôle prospection-rdv, jamais) : Wizard,
 * Brand Deals, Trading, Social, AdPilot, Creative Engine, Analytics, Content Lab,
 * Lead Magnets, Chats, Workflows, Skills, Compute, Optimal Engine, Brain Files,
 * Drift, Usage, Blueprint et Roadmap.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'command',
    title: null,
    label: 'Commande',
    items: [
      { href: '/', label: "Aujourd'hui", icon: Home, keywords: 'accueil centre de commande tableau de bord aujourd hui home dashboard today' },
      { href: '/prospection', label: 'Prospection', icon: PhoneCall, keywords: "liste d'appels du jour rappels cold call téléphone appeler", match: ['/prospection'] },
      { href: '/appels', label: 'Appels', icon: PhoneOutgoing, keywords: "mes appels historique des appels résultats qui a appelé doublon d'appel" },
      { href: '/inbox', label: 'Boîte de réception', icon: MessageSquare, keywords: 'messages e-mail email whatsapp slack inbox comms' },
    ],
  },
  {
    id: 'revenue',
    title: 'Ventes',
    label: 'Ventes',
    items: [
      { href: '/entreprises', label: 'Entreprises', icon: Building2, keywords: 'sociétés comptes prospects artisans grossistes companies' },
      { href: '/contacts', label: 'Contacts', icon: Contact, keywords: 'personnes interlocuteurs fiche contact people' },
      { href: '/opportunites', label: 'Opportunités', icon: Handshake, keywords: 'pipeline vente deals affaires devis propositions' },
      { href: '/suivi', label: 'Suivi', icon: ClipboardCheck, keywords: 'suivi vues sans prochaine action réponses non traitées devis projets bloqués incidents ouverts' },
      { href: '/funnel', label: 'Funnel', icon: Filter, keywords: 'entonnoir pipeline étapes conversion funnel' },
      { href: '/rdv', label: 'Rendez-vous', icon: CalendarDays, keywords: 'rdv cal.com agenda réservations rendez-vous' },
      { href: '/offres', label: 'Offres', icon: Package, keywords: 'catalogue offres niveaux sur mesure outil' },
    ],
  },
  {
    id: 'workforce',
    title: 'Livraison',
    label: 'Livraison',
    items: [
      { href: '/projets', label: 'Projets', icon: FolderKanban, keywords: 'livraison projets jalons recette production incidents' },
      { href: '/tasks', label: 'Tâches', icon: ListChecks, keywords: 'tâches todo à faire tasks' },
      { href: '/clients', label: 'Clients', icon: Briefcase, keywords: 'clients confirmés demandes travaux clients' },
    ],
  },
  {
    id: 'growth',
    title: 'Pilotage',
    label: 'Pilotage',
    items: [
      { href: '/equipe', label: 'Équipe', icon: UsersRound, keywords: 'équipe prospecteurs attribution réattribuer répartition' },
      { href: '/journal', label: 'Journal', icon: History, keywords: "journal d'activité de l'équipe qui a fait quoi historique" },
      { href: '/finances', label: 'Finances', icon: Wallet, keywords: 'argent paiements abonnements coûts marges finances' },
    ],
  },
  {
    id: 'knowledge',
    title: 'Connaissances',
    label: 'Connaissances',
    items: [
      { href: '/knowledge', label: 'Graphe', icon: Waypoints, keywords: 'graphe connaissances liens knowledge graph' },
      { href: '/connaissances', label: 'Provenance', icon: BookOpenCheck, keywords: 'connaissances provenance hypothèses décisions diagnostics partenaires' },
    ],
  },
  {
    id: 'system',
    title: 'Système',
    label: 'Système',
    items: [
      { href: '/integrations', label: 'Intégrations', icon: Plug, keywords: 'intégrations connecteurs cal.com outils clés' },
      { href: '/setup', label: 'Réglages', icon: Wrench, keywords: 'réglages paramètres sécurité comptes apparence modules settings' },
    ],
  },
];

/** Every sidebar item, top to bottom. */
export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Visible top-to-bottom order across all groups. */
export const NAV_ORDER: string[] = NAV_ITEMS.map((i) => i.href);

/** Digit keys 1–9: the first nine views in visible order, minus AdPilot
 *  (reachable through ⌘K). 1 Aujourd'hui, 2 Prospection, 3 Boîte de réception, 4 Entreprises … 9 Offres. */
export const DIGIT_VIEWS: string[] = digitViewsFor([]);

/** The digit views with some modules switched off in Settings (lib/modules.ts):
 *  the keys close up over what is left, in the same visible order. */
export function digitViewsFor(off: readonly string[]): string[] {
  return NAV_ORDER.filter((href) => href !== '/adpilot' && !off.includes(href)).slice(0, 9);
}

/** Palette-only views: real pages that are deliberately not in the sidebar. */
export const NAV_EXTRA: NavItem[] = [
];

/** The group an href belongs to. */
export function groupOf(href: string): NavGroup | undefined {
  return NAV_GROUPS.find((g) => g.items.some((i) => i.href === href));
}

/**
 * The one sidebar href to highlight for a pathname, or null. Exact match
 * wins; otherwise the longest item href (or `match` alias) that is a path
 * prefix. `/` matches only `/`. Unknown paths highlight nothing rather than
 * the wrong thing.
 */
export function activeHref(pathname: string): string | null {
  const clean = (pathname.split(/[?#]/)[0] || '/').replace(/(.)\/+$/, '$1');
  let best: { href: string; len: number } | null = null;
  for (const item of NAV_ITEMS) {
    for (const prefix of [item.href, ...(item.match ?? [])]) {
      if (clean === prefix) {
        if (prefix === item.href) return item.href;
        if (!best || prefix.length + 1 > best.len) best = { href: item.href, len: prefix.length + 1 };
      } else if (prefix !== '/' && clean.startsWith(`${prefix}/`) && (!best || prefix.length > best.len)) {
        best = { href: item.href, len: prefix.length };
      }
    }
  }
  return best?.href ?? null;
}

/**
 * What a sidebar tooltip says for an item (SPEC S09 FR-14, S12 §4.4). In the
 * rail the group names are not visible, so the first item of each titled
 * group carries its group ("Revenue · Funnel"); the rest show their label.
 * The digit is the working 1–9 shortcut when the item has one.
 */
export function navTooltip(
  href: string,
  mode: 'rail' | 'full',
  off: readonly string[] = [],
): { group: string | null; label: string; digit: number | null } | null {
  for (const g of NAV_GROUPS) {
    const items = g.items.filter((it) => !off.includes(it.href));
    const i = items.findIndex((it) => it.href === href);
    if (i < 0) continue;
    const d = digitViewsFor(off).indexOf(href);
    return {
      group: mode === 'rail' && i === 0 && g.title ? g.title : null,
      label: items[i].label,
      digit: d >= 0 ? d + 1 : null,
    };
  }
  return null;
}
