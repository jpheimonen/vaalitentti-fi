/**
 * Content container — wrapper for long-form text (roasts, transcripts).
 *
 * Provides readable typography and spacing within the brutalist aesthetic.
 * Two variants: "roast" (aggressive red accent) and "transcript" (blue accent).
 */
export interface ContentContainerProps {
  /** The visual variant — determines accent color and styling. */
  variant: 'roast' | 'transcript';
  /** Section title displayed above the content. */
  title: string;
  /** Optional subtitle or metadata line. */
  subtitle?: string;
  /** The content to render. */
  children: React.ReactNode;
}

const VARIANT_STYLES = {
  roast: {
    border: 'border-accent-red',
    accent: 'text-accent-red',
    bg: 'bg-brutal-darker',
  },
  transcript: {
    border: 'border-accent-blue',
    accent: 'text-accent-blue',
    bg: 'bg-brutal-darker',
  },
} as const;

export function ContentContainer({ variant, title, subtitle, children }: ContentContainerProps) {
  const styles = VARIANT_STYLES[variant];

  return (
    <section
      className={`border-l-[6px] ${styles.border} ${styles.bg} p-6 md:p-8`}
      data-testid={`content-container-${variant}`}
    >
      {/* Section title */}
      <h2
        className={`mb-2 text-2xl ${styles.accent} md:text-3xl`}
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {title}
      </h2>

      {/* Optional subtitle / metadata */}
      {subtitle && (
        <p
          className="mb-6 text-xs uppercase tracking-wider text-brutal-muted md:text-sm"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {subtitle}
        </p>
      )}

      {/* Content area with readable typography */}
      <div
        className="prose-brutal max-w-none text-base leading-relaxed text-brutal-light md:text-lg"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {children}
      </div>
    </section>
  );
}
