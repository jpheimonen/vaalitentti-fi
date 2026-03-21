/**
 * Constituencies browse page — lists all electoral districts.
 *
 * Entry point for voters who know their constituency and want
 * to find local candidates. Generated statically at build time.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { initI18n, t } from '@vaalitentti/shared/i18n';
import { getConstituenciesBrowseData } from '@/lib/content-loader';

// Ensure i18n is initialized for server-side rendering
initI18n();

// ─── SEO Metadata ────────────────────────────────────────────────────────────

export async function generateMetadata(): Promise<Metadata> {
  const title = `${t('constituenciesPage.title')} ${t('constituencyPage.meta.titleSuffix')}`;
  const description = t('constituenciesPage.meta.description');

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

export default async function ConstituenciesBrowsePage() {
  const data = await getConstituenciesBrowseData();

  return (
    <div className="brutal-container py-8 md:py-12">
      {/* Navigation */}
      <nav
        className="mb-6 text-xs uppercase tracking-wider md:text-sm"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        <Link href="/" className="text-brutal-muted hover:text-accent-yellow">
          {t('common.nav.home')}
        </Link>
      </nav>

      {/* Page Header */}
      <header className="mb-8">
        <h1
          className="mb-4 text-3xl leading-none text-brutal-pure-white md:text-5xl"
          style={{ fontFamily: 'var(--font-heading)' }}
        >
          {t('constituenciesPage.title')}
        </h1>
        <p
          className="text-sm text-brutal-muted md:text-base"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('constituenciesPage.subtitle')}
        </p>
      </header>

      <hr className="brutal-divider" />

      {/* Constituency Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {data.constituencies.map(({ constituency, candidateCount }) => (
          <Link
            key={constituency.slug}
            href={`/constituencies/${constituency.slug}`}
            className="group block border-b-0 hover:border-b-0"
          >
            <article className="brutal-card transition-none group-hover:border-accent-yellow">
              <h2
                className="mb-2 text-xl text-brutal-pure-white md:text-2xl"
                style={{ fontFamily: 'var(--font-heading)' }}
              >
                {constituency.name}
              </h2>
              {constituency.region && (
                <p
                  className="mb-2 text-xs text-brutal-muted md:text-sm"
                  style={{ fontFamily: 'var(--font-body)' }}
                >
                  {constituency.region}
                </p>
              )}
              <p
                className="text-xs uppercase tracking-wider text-brutal-muted md:text-sm"
                style={{ fontFamily: 'var(--font-body)' }}
              >
                {t('constituenciesPage.candidateCount', undefined, {
                  count: candidateCount,
                })}
              </p>
            </article>
          </Link>
        ))}
      </div>
    </div>
  );
}
