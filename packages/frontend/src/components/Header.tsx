'use client';

import Link from 'next/link';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { Navigation } from './Navigation';
import { TranslateButton } from './TranslateButton';

// Ensure i18n is initialized
initI18n();

/**
 * Site header — "VAALITENTTI.FI" screaming from the top of the page.
 * Brutalist styling: oversized title, thick borders, raw layout.
 */
export function Header() {
  return (
    <header className="border-b-[6px] border-brutal-gray bg-brutal-black">
      <div className="brutal-container">
        {/* Top bar: title + translate button */}
        <div className="flex items-center justify-between py-4 md:py-6">
          <Link href="/" className="border-b-0 hover:border-b-0">
            <h1
              className="text-3xl leading-none tracking-tighter text-brutal-pure-white md:text-5xl"
              style={{ fontFamily: 'var(--font-heading)' }}
            >
              {t('common.siteName').toUpperCase()}
            </h1>
          </Link>
          <TranslateButton />
        </div>

        {/* Tagline */}
        <p
          className="pb-3 text-xs uppercase tracking-widest text-accent-red md:text-sm"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('common.siteTagline')}
        </p>

        {/* Navigation */}
        <Navigation />
      </div>
    </header>
  );
}
