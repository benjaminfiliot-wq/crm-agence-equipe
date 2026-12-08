import Link from 'next/link';
import { SetupLink } from '@/components/SetupLink';
import { rangeContaining, sinceText } from '@/lib/tasks-metrics';

/**
 * The honest empty state for a run chart on /tasks (S04 F-T8, H27).
 *
 * Runs exist but none fall in the window: say how long ago the last one was
 * and offer the smallest page range that contains it. Only when nothing has
 * ever run does it say so, with the Set up link.
 */
export function RunsEmpty({
  windowLabel,
  lastRunAt,
  now,
  minDays = 0,
}: {
  /** "the last 30 days" */
  windowLabel: string;
  lastRunAt: string | null;
  now: number;
  /** never offer a range narrower than this (the page range already shown) */
  minDays?: number;
}) {
  if (!lastRunAt) {
    return (
      <>
        <div className="text-[13px] text-os-muted">Aucune exécution d’agent enregistrée pour l’instant</div>
        <div className="max-w-[260px] text-[12px] leading-relaxed text-os-dim">
          Le taux de réussite est mesuré sur de vraies exécutions.
        </div>
        <SetupLink href="/agents" hint="Les agents s’exécutent sur l’hôte ; mettez-en un en ligne pour commencer à enregistrer des exécutions." />
      </>
    );
  }

  const wider = rangeContaining(lastRunAt, now);
  const offer = wider && wider.days > minDays ? wider : null;

  return (
    <>
      <div className="text-[13px] text-os-muted">
        Aucune exécution sur {windowLabel} · dernière exécution {sinceText(lastRunAt, now)}
      </div>
      {offer && (
        <Link
          href={`/tasks?range=${offer.id}#outcomes`}
          className="text-[12px] text-[var(--accent)] underline-offset-2 hover:underline"
        >
          Élargir à {offer.days === 365 ? '12 mois' : `${offer.days} jours`}
        </Link>
      )}
    </>
  );
}
