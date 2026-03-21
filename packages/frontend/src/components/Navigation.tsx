'use client';

import Link from 'next/link';
import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

interface NavItem {
  href: string;
  labelKey: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', labelKey: 'common.nav.home' },
  { href: '/constituencies', labelKey: 'common.nav.constituencies' },
  { href: '/search', labelKey: 'common.nav.search' },
];

/**
 * Main navigation — horizontal links with brutalist styling.
 * Thick bottom border on the active state, aggressive hover.
 */
export function Navigation() {
  return (
    <nav className="border-t-[3px] border-brutal-gray" data-testid="main-navigation">
      <ul className="flex gap-0">
        {NAV_ITEMS.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="block border-b-[3px] border-transparent px-4 py-3 text-sm font-bold uppercase tracking-wider text-brutal-light no-underline transition-none hover:border-accent-red hover:bg-brutal-dark hover:text-brutal-pure-white md:px-6 md:text-base"
              style={{ fontFamily: 'var(--font-body)' }}
            >
              {t(item.labelKey)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
