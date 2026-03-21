/**
 * Party page — static generation of individual party pages.
 *
 * Displays the party's AI-generated roast, all candidates in the party,
 * and aggregated statistics. Generated statically at build time.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { initI18n, t } from '@vaalitentti/shared/i18n';
import { CandidateCard } from '@/components/CandidateCard';
import { ContentContainer } from '@/components/ContentContainer';
import { EmptyStateNoPartyRoast } from '@/components/EmptyStateNoPartyRoast';
import {
  getAllPartySlugs,
  getPartyPageData,
  type PartyPageData,
} from '@/lib/content-loader';

// Ensure i18n is initialized for server-side rendering
initI18n();

// ─── Static Generation ───────────────────────────────────────────────────────

/**
 * Generate static params for all parties.
 */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const slugs = await getAllPartySlugs();
  return slugs.map((slug) => ({ slug }));
}

/**
 * Generate SEO metadata for a party page.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPartyPageData(slug);

  if (!data) {
    return { title: 'Party Not Found — Vaalitentti.fi' };
  }

  const title = `${data.party.name} (${data.party.abbreviation}) ${t('partyPage.meta.titleSuffix')}`;
  const description = t('partyPage.meta.description', 'en', {
    partyName: data.party.name,
    abbreviation: data.party.abbreviation,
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

export default async function PartyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getPartyPageData(slug);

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
          href="/"
          className="text-brutal-muted hover:text-accent-yellow"
        >
          {t('common.nav.home')}
        </Link>
      </nav>

      {/* Party header */}
      <PartyHeader data={data} />

      <hr className="brutal-divider" />

      {/* Party stats */}
      <PartyStats stats={data.stats} />

      <hr className="brutal-divider" />

      {/* Party roast section */}
      <PartyRoastSection data={data} />

      <hr className="brutal-divider" />

      {/* Candidate listing */}
      <CandidateListing data={data} />
    </div>
  );
}

// ─── Section Components ──────────────────────────────────────────────────────

/** Party header with name and abbreviation. */
function PartyHeader({ data }: { data: PartyPageData }) {
  return (
    <header className="mb-8">
      <div className="mb-3 flex items-baseline gap-4">
        <span
          className="text-4xl text-accent-yellow md:text-6xl"
          style={{ fontFamily: 'var(--font-heading)', fontWeight: 900 }}
        >
          {data.party.abbreviation}
        </span>
      </div>
      <h1
        className="mb-4 text-3xl leading-none text-brutal-pure-white md:text-5xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {data.party.name}
      </h1>
      <p
        className="text-sm text-brutal-muted md:text-base"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('partyPage.candidateCount', undefined, {
          count: data.stats.totalCandidates,
        })}
      </p>
    </header>
  );
}

/** Party statistics bar. */
function PartyStats({
  stats,
}: {
  stats: PartyPageData['stats'];
}) {
  return (
    <section className="mb-2">
      <div className="flex flex-wrap gap-6">
        <StatItem
          value={stats.totalCandidates}
          label={t('partyPage.stats.totalCandidates', undefined, {
            count: stats.totalCandidates,
          })}
        />
        <StatItem
          value={stats.roastedCount}
          label={t('partyPage.stats.roastedCount', undefined, {
            count: stats.roastedCount,
          })}
          accent="text-accent-red"
        />
        <StatItem
          value={stats.tenttiCount}
          label={t('partyPage.stats.tenttiCount', undefined, {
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

/** Party roast section. */
function PartyRoastSection({ data }: { data: PartyPageData }) {
  return (
    <section className="mb-2">
      {data.partyRoast ? (
        <ContentContainer
          variant="roast"
          title={t('partyPage.roastSummary')}
        >
          {data.partyRoast.content
            .split('\n\n')
            .filter((p) => p.trim())
            .map((paragraph, index) => (
              <p key={index} className="mb-4 last:mb-0">
                {paragraph.trim()}
              </p>
            ))}
        </ContentContainer>
      ) : (
        <EmptyStateNoPartyRoast />
      )}
    </section>
  );
}

/** Candidate listing section. */
function CandidateListing({ data }: { data: PartyPageData }) {
  return (
    <section>
      <h2
        className="mb-6 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('partyPage.candidates.title')}
      </h2>

      {data.candidates.length === 0 ? (
        <p
          className="text-sm text-brutal-muted md:text-base"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('partyPage.candidates.noResults')}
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
