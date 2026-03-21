/**
 * Front page placeholder.
 *
 * The actual front page content (featured grillings, stats, hero section)
 * is implemented in step 014. This placeholder demonstrates the layout
 * and design system working together.
 */
export default function HomePage() {
  return (
    <div className="brutal-container py-12 md:py-20">
      {/* Hero placeholder */}
      <section className="mb-12 md:mb-20">
        <h1
          className="mb-6 text-4xl leading-none text-brutal-pure-white md:text-6xl"
          style={{ fontFamily: 'var(--font-heading)' }}
        >
          EVERY CANDIDATE.
          <br />
          <span className="text-accent-red">GRILLED BY AI.</span>
        </h1>
        <p
          className="max-w-2xl text-base text-brutal-light md:text-lg"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          No softball questions. No campaign slogans. Just your vaalikone answers
          vs. an AI that actually read them.
        </p>
      </section>

      <hr className="brutal-divider" />

      {/* Placeholder content note */}
      <section className="py-8">
        <p
          className="text-xs uppercase tracking-widest text-brutal-muted"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          Content pages coming in steps 013-015.
        </p>
      </section>
    </div>
  );
}
