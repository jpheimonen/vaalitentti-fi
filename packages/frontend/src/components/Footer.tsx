'use client';

import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * Site footer — minimal, brutalist.
 * Description of the site, legal/satire disclaimer. All text from i18n.
 */
export function Footer() {
  return (
    <footer className="border-t-[6px] border-brutal-gray bg-brutal-darker">
      <div className="brutal-container py-8 md:py-12">
        {/* Site description */}
        <p
          className="mb-4 text-sm text-brutal-light md:text-base"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('common.footer.description')}
        </p>

        {/* Thick divider */}
        <hr className="brutal-divider" />

        {/* Disclaimer */}
        <p
          className="mb-6 text-xs uppercase leading-relaxed tracking-wider text-brutal-muted md:text-sm"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('common.footer.disclaimer')}
        </p>

        {/* Copyright */}
        <p
          className="text-xs text-brutal-muted"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          © {t('common.footer.copyright')}
        </p>
      </div>
    </footer>
  );
}
