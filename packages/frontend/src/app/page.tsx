/**
 * Front page — the site's landing page.
 *
 * Bold, confrontational introduction to vaalitentti.fi with featured roasts,
 * featured parties, navigation shortcuts, and site description.
 * Generated statically at build time using ranked content.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { initI18n, t } from '@vaalitentti/shared/i18n';
import { CandidateCard } from '@/components/CandidateCard';
import { PartyCard } from '@/components/PartyCard';
import { getFrontPageData, type FrontPageData } from '@/lib/content-loader';

// Ensure i18n is initialized for server-side rendering
initI18n();

// ─── SEO Metadata ────────────────────────────────────────────────────────────

export function generateMetadata(): Metadata {
  const title = `${t('common.siteName')} — ${t('common.siteTagline')}`;
  const description = t('frontPage.hero.subtitle');

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: t('common.siteName'),
    },
  };
}

export default async function HomePage() {
  const data = await getFrontPageData();

  return (
    <div className="brutal-container py-12 md:py-20" data-testid="front-page">
      {/* Hero section */}
      <HeroSection />

      <hr className="brutal-divider" />

      {/* Stats bar */}
      <StatsBar stats={data.stats} />

      <hr className="brutal-divider" />

      {/* Featured roasts */}
      <FeaturedRoastsSection candidates={data.featuredCandidates} />

      <hr className="brutal-divider" />

      {/* Featured parties */}
      <FeaturedPartiesSection parties={data.featuredParties} />

      <hr className="brutal-divider" />

      {/* Navigation shortcuts */}
      <NavigationShortcuts />

      <hr className="brutal-divider" />

      {/* About section */}
      <AboutSection />
    </div>
  );
}

// ─── Section Components ──────────────────────────────────────────────────────

/** Hero section — bold, confrontational introduction. */
function HeroSection() {
  return (
    <section className="mb-12 md:mb-20" data-testid="hero-section">
      <h1
        className="mb-6 text-4xl leading-none text-brutal-pure-white md:text-6xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('frontPage.hero.titleLine1').toUpperCase()}
        <br />
        <span className="text-accent-red">{t('frontPage.hero.titleLine2').toUpperCase()}</span>
      </h1>
      <p
        className="mb-8 max-w-2xl text-base text-brutal-light md:text-lg"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('frontPage.hero.subtitle')}
      </p>
      <Link
        href="/constituencies"
        className="inline-block border-[3px] border-accent-red bg-accent-red px-6 py-3 text-sm font-bold uppercase tracking-wider text-brutal-black no-underline transition-none hover:bg-brutal-black hover:text-accent-red md:text-base"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('frontPage.hero.cta')}
      </Link>
    </section>
  );
}

/** Stats bar showing site-wide numbers. */
function StatsBar({ stats }: { stats: FrontPageData['stats'] }) {
  return (
    <section className="py-6 md:py-8">
      <div className="grid grid-cols-2 gap-6 md:grid-cols-3">
        <StatBlock
          value={stats.roastedCount}
          label={t('frontPage.stats.candidatesGrilled', undefined, {
            count: stats.roastedCount,
          })}
        />
        <StatBlock
          value={stats.totalParties}
          label={t('frontPage.stats.partiesRepresented', undefined, {
            count: stats.totalParties,
          })}
        />
        <StatBlock
          value={stats.totalConstituencies}
          label={t('frontPage.stats.constituenciesCovered', undefined, {
            count: stats.totalConstituencies,
          })}
        />
      </div>
    </section>
  );
}

/** A single stat block. */
function StatBlock({ value, label }: { value: number; label: string }) {
  return (
    <div className="text-center">
      <div
        className="mb-1 text-3xl text-accent-yellow md:text-4xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {value}
      </div>
      <div
        className="text-xs uppercase tracking-wider text-brutal-muted md:text-sm"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {label.replace(String(value), '').trim()}
      </div>
    </div>
  );
}

/** Featured roasts section — top-ranked candidates. */
function FeaturedRoastsSection({
  candidates,
}: {
  candidates: FrontPageData['featuredCandidates'];
}) {
  return (
    <section className="py-6 md:py-8">
      <h2
        className="mb-6 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('frontPage.featured.title')}
      </h2>

      {candidates.length === 0 ? (
        <p
          className="text-sm text-brutal-muted md:text-base"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('frontPage.featured.noContent')}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2" data-testid="featured-candidates">
          {candidates.map((item) => (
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

/** Featured parties section — parties with party roasts. */
function FeaturedPartiesSection({ parties }: { parties: FrontPageData['featuredParties'] }) {
  if (parties.length === 0) {
    return null;
  }

  return (
    <section className="py-6 md:py-8">
      <h2
        className="mb-6 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('frontPage.featuredParties.title')}
      </h2>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {parties.map(({ party, candidateCount, hasPartyRoast }) => (
          <PartyCard
            key={party.slug}
            party={party}
            candidateCount={candidateCount}
            hasPartyRoast={hasPartyRoast}
          />
        ))}
      </div>
    </section>
  );
}

/** Navigation shortcuts — quick links to discovery paths. */
function NavigationShortcuts() {
  const shortcuts = [
    {
      href: '/constituencies',
      label: t('frontPage.navigation.browseConstituencies'),
      icon: '🗺️',
    },
    {
      href: '/search',
      label: t('frontPage.navigation.searchCandidates'),
      icon: '🔍',
    },
  ];

  return (
    <section className="py-6 md:py-8">
      <div className="grid gap-4 md:grid-cols-2">
        {shortcuts.map(({ href, label, icon }) => (
          <Link key={href} href={href} className="group block border-b-0 hover:border-b-0">
            <div className="flex items-center gap-4 border-[3px] border-brutal-gray bg-brutal-darker p-6 transition-none group-hover:border-accent-yellow">
              <span className="text-3xl">{icon}</span>
              <span
                className="text-lg font-bold uppercase tracking-wider text-brutal-light group-hover:text-brutal-pure-white md:text-xl"
                style={{ fontFamily: 'var(--font-body)' }}
              >
                {label}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** About section — site description. */
function AboutSection() {
  return (
    <section className="py-6 md:py-8">
      <h2
        className="mb-4 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('frontPage.about.title')}
      </h2>
      <p
        className="max-w-3xl text-base leading-relaxed text-brutal-light md:text-lg"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('frontPage.about.description')}
      </p>
    </section>
  );
}
