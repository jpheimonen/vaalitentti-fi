/**
 * Constituency page — static generation of individual constituency pages.
 *
 * Displays all candidates running in this electoral district,
 * party breakdown, and aggregated statistics.
 * Generated statically at build time.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { initI18n, t } from '@vaalitentti/shared/i18n';
import { CandidateCard } from '@/components/CandidateCard';
import {
  getAllConstituencySlugs,
  getConstituencyPageData,
  type ConstituencyPageData,
} from '@/lib/content-loader';

// Ensure i18n is initialized for server-side rendering
initI18n();

// ─── Static Generation ───────────────────────────────────────────────────────

/**
 * Generate static params for all constituencies.
 */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const slugs = await getAllConstituencySlugs();
  return slugs.map((slug) => ({ slug }));
}

/**
 * Generate SEO metadata for a constituency page.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getConstituencyPageData(slug);

  if (!data) {
    return { title: 'Constituency Not Found — Vaalitentti.fi' };
  }

  const title = `${data.constituency.name} ${t('constituencyPage.meta.titleSuffix')}`;
  const description = t('constituencyPage.meta.description', 'en', {
    constituencyName: data.constituency.name,
  });

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
    },
  };
}

// ─── Page Component ──────────────────────────────────────────────────────────

export default async function ConstituencyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getConstituencyPageData(slug);

  if (!data) {
    notFound();
  }

  return (
    <div className="brutal-container py-8 md:py-12">
      {/* Navigation */}
      <nav
        className="mb-6 text-xs uppercase tracking-wider md:text-sm"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        <Link
          href="/constituencies"
          className="text-brutal-muted hover:text-accent-yellow"
        >
          ← {t('common.nav.constituencies')}
        </Link>
      </nav>

      {/* Constituency header */}
      <header className="mb-8">
        <h1
          className="mb-4 text-3xl leading-none text-brutal-pure-white md:text-5xl"
          style={{ fontFamily: 'var(--font-heading)' }}
        >
          {data.constituency.name}
        </h1>
        <p
          className="text-sm text-brutal-muted md:text-base"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('constituencyPage.candidateCount', undefined, {
            count: data.stats.totalCandidates,
          })}
        </p>
      </header>

      <hr className="brutal-divider" />

      {/* Stats */}
      <ConstituencyStats stats={data.stats} />

      <hr className="brutal-divider" />

      {/* Party breakdown */}
      <PartyBreakdownSection partyBreakdown={data.partyBreakdown} />

      <hr className="brutal-divider" />

      {/* Candidate listing */}
      <CandidateListing data={data} />
    </div>
  );
}

// ─── Section Components ──────────────────────────────────────────────────────

/** Constituency statistics bar. */
function ConstituencyStats({
  stats,
}: {
  stats: ConstituencyPageData['stats'];
}) {
  return (
    <section className="mb-2">
      <div className="flex flex-wrap gap-6">
        <StatItem
          value={stats.totalCandidates}
          label={t('constituencyPage.stats.totalCandidates', undefined, {
            count: stats.totalCandidates,
          })}
        />
        <StatItem
          value={stats.roastedCount}
          label={t('constituencyPage.stats.roastedCount', undefined, {
            count: stats.roastedCount,
          })}
          accent="text-accent-red"
        />
        <StatItem
          value={stats.tenttiCount}
          label={t('constituencyPage.stats.tenttiCount', undefined, {
            count: stats.tenttiCount,
          })}
          accent="text-accent-blue"
        />
      </div>
    </section>
  );
}

/** Single stat display. */
function StatItem({
  value,
  label,
  accent,
}: {
  value: number;
  label: string;
  accent?: string;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <span
        className={`text-2xl md:text-3xl ${accent ?? 'text-brutal-pure-white'}`}
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {value}
      </span>
      <span
        className="text-xs uppercase tracking-wider text-brutal-muted"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {label.replace(String(value), '').trim()}
      </span>
    </div>
  );
}

/** Party breakdown section. */
function PartyBreakdownSection({
  partyBreakdown,
}: {
  partyBreakdown: ConstituencyPageData['partyBreakdown'];
}) {
  if (partyBreakdown.length === 0) {
    return null;
  }

  return (
    <section className="mb-2">
      <h2
        className="mb-6 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('constituencyPage.partyBreakdown.title')}
      </h2>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {partyBreakdown.map(({ party, count }) => (
          <Link
            key={party.slug}
            href={`/parties/${party.slug}`}
            className="group block border-b-0 hover:border-b-0"
          >
            <div className="flex items-center gap-3 border-[3px] border-brutal-gray bg-brutal-darker p-4 transition-none group-hover:border-accent-yellow">
              <span
                className="text-xl text-accent-yellow md:text-2xl"
                style={{ fontFamily: 'var(--font-heading)', fontWeight: 900 }}
              >
                {party.abbreviation}
              </span>
              <span
                className="flex-1 text-sm text-brutal-light md:text-base"
                style={{ fontFamily: 'var(--font-body)' }}
              >
                {party.name}
              </span>
              <span
                className="text-xs text-brutal-muted md:text-sm"
                style={{ fontFamily: 'var(--font-body)' }}
              >
                {t('partyPage.candidateCount', undefined, { count })}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Candidate listing section. */
function CandidateListing({ data }: { data: ConstituencyPageData }) {
  return (
    <section>
      <h2
        className="mb-6 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('constituencyPage.candidates.title')}
      </h2>

      {data.candidates.length === 0 ? (
        <p
          className="text-sm text-brutal-muted md:text-base"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('constituencyPage.candidates.noResults')}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.candidates.map((item) => (
            <CandidateCard
              key={item.candidate.slug}
              candidate={item.candidate}
              partyName={item.partyName}
              constituencyName={item.constituencyName}
              hasRoast={item.hasRoast}
              hasTranscript={item.hasTranscript}
            />
          ))}
        </div>
      )}
    </section>
  );
}
