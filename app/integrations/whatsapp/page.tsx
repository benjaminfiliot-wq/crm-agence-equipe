import { PageHeader } from '@/components/PageHeader';
import { SectionHead } from '@/components/terminal';
import { ConnectFlow } from '@/components/ConnectFlow';
import { whatsappStatus, sendConfigured } from '@/lib/connectors/whatsapp';
import { WhatsAppG } from '@/components/integrations/WhatsAppG';
import { getAppearance } from '@/lib/appearance-server';
import { treeFor } from '@/lib/appearance';

export const dynamic = 'force-dynamic';

/**
 * WhatsApp configuration — the deeper surface behind the tile.
 *
 * It exists because one green "connected" dot was misleading: GladOS reads
 * WhatsApp from the desktop app on this Mac and cannot send a single message
 * that way. Reading and sending are separate connections with separate
 * limits, so each is stated on its own here, with what it does and does not
 * make possible.
 */

type Row = { label: string; value: string };

function Facts({ rows }: { rows: Row[] }) {
  return (
    <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[150px_1fr]">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-os-dim">{r.label}</dt>
          <dd className="text-[12.5px] leading-relaxed text-os-text">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Pill({ state }: { state: 'connected' | 'not_configured' | 'error' }) {
  const label = state === 'connected' ? 'En direct' : state === 'error' ? 'Erreur' : 'Non configuré';
  const tone =
    state === 'connected'
      ? 'text-os-accent'
      : state === 'error'
        ? 'text-[var(--err)]'
        : 'text-os-dim';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-[3px] font-mono text-[10.5px] uppercase tracking-[0.1em] ${tone}`}
      style={{ borderColor: 'var(--border)' }}
    >
      <span
        className="h-[6px] w-[6px] rounded-full"
        style={{ background: state === 'connected' ? 'var(--accent)' : state === 'error' ? 'var(--err)' : 'var(--text-3)' }}
      />
      {label}
    </span>
  );
}

export default async function WhatsAppConfigPage() {
  const status = await whatsappStatus();
  const capabilities = status.capabilities ?? [];
  const read = capabilities.find((c) => c.id === 'read');
  const send = capabilities.find((c) => c.id === 'send');
  const canSend = sendConfigured();

  // Two trees, one fetch (glados-ui SPEC X5, S05 F05.80).
  if (treeFor(getAppearance(), '/integrations/whatsapp') === 'glados') {
    return <WhatsAppG readState={read?.state ?? status.state} readDetail={read?.detail ?? status.detail} sendState={send?.state ?? 'not_configured'} canSend={canSend} />;
  }

  return (
    <div>
      <PageHeader eyebrow="Réglages de la connexion" title="WhatsApp" back={{ href: '/integrations', label: 'Intégrations' }} />

      <p className="mb-8 max-w-[58ch] text-[13px] leading-relaxed text-os-dim">
        WhatsApp, ce sont deux connexions, pas une. La lecture passe par l’application de bureau déjà installée sur
        ce Mac. L’envoi ne peut pas du tout utiliser cette voie : il lui faut un numéro WhatsApp Business
        dédié. Chacune se configure séparément ci-dessous.
      </p>

      <section className="mb-8">
        <SectionHead label="Lecture" count={1} />
        <div className="rounded-lg-t border border-os-border bg-os-surface p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[14.5px] font-medium text-os-text">Application de bureau locale</div>
              <div className="mt-1 text-[12.5px] text-os-dim">Lit la base WhatsApp de ce Mac, en lecture seule</div>
            </div>
            <Pill state={read?.state ?? status.state} />
          </div>
          <Facts
            rows={[
              { label: 'État', value: read?.detail ?? status.detail },
              { label: 'Configuration', value: 'Rien à coller. Nécessite l’application de bureau connectée, et l’accès complet au disque pour le processus qui fait tourner ce CRM.' },
              { label: 'Ce que ça apporte', value: 'Toutes les conversations, le vrai historique des messages, les photos de profil et les médias téléchargés : notes vocales, images, vidéos, documents.' },
              { label: 'Ce que ça ne permet pas', value: 'Envoyer quoi que ce soit. L’application garde la session de chiffrement : écrire dans sa base ne transmet rien.' },
            ]}
          />
        </div>
      </section>

      <section className="mb-8">
        <SectionHead label="Envoi" count={1} />
        <div className="rounded-lg-t border border-os-border bg-os-surface p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[14.5px] font-medium text-os-text">WhatsApp Business Cloud API</div>
              <div className="mt-1 text-[12.5px] text-os-dim">L’API officielle de Meta, sur un numéro professionnel</div>
            </div>
            <Pill state={send?.state ?? 'not_configured'} />
          </div>
          <Facts
            rows={[
              { label: 'Configuration', value: 'Collez l’identifiant du numéro de téléphone et le jeton d’accès depuis developers.facebook.com → votre application → WhatsApp → API Setup.' },
              { label: 'Ce que ça apporte', value: 'Des réponses envoyées d’ici à toute personne ayant écrit à votre numéro professionnel, dans les 24 heures suivant son dernier message.' },
              {
                label: 'Ce que ça ne permet pas',
                value:
                  'Joindre les conversations personnelles ci-dessus. Il fonctionne sur un numéro professionnel distinct, ne peut pas écrire aux groupes ni aux identifiants liés, et hors de la fenêtre de 24 heures seuls les modèles pré-approuvés passent.',
              },
            ]}
          />
          <div className="mt-5 border-t border-os-hairline pt-4">
            <ConnectFlow
              slug="whatsapp"
              connected={canSend}
              keySaved={canSend}
              keys={['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ACCESS_TOKEN']}
            />
          </div>
        </div>
      </section>

      <section className="mb-8">
        <SectionHead label="Autres façons d’envoyer" count={1} />
        <div className="rounded-lg-t border border-os-border bg-os-surface p-6">
          <div className="text-[14.5px] font-medium text-os-text">Appareil associé</div>
          <div className="mt-1 text-[12.5px] text-os-dim">Non développé</div>
          <Facts
            rows={[
              {
                label: 'De quoi il s’agit',
                value:
                  'Associer ce CRM à votre compte personnel par QR code, comme le fait WhatsApp Web. C’est la seule voie qui permette de répondre aux conversations personnelles et aux groupes ci-dessus.',
              },
              {
                label: 'Pourquoi ce n’est pas proposé',
                value:
                  'Cette méthode repose sur une bibliothèque non officielle. Meta ne l’autorise pas et des comptes sont bannis pour usage automatisé : c’est donc une décision délibérée, pas un choix par défaut.',
              },
            ]}
          />
        </div>
      </section>
    </div>
  );
}
