/**
 * Candidate page — static generation of individual candidate pages.
 *
 * Displays the candidate's AI-generated roast, tentti transcript,
 * rich metadata, and vaalikone answers. This is where the performance art lives.
 *
 * Generated statically at build time from YAML content and exported transcripts.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { initI18n, t } from '@vaalitentti/shared/i18n';
import type { ChatMessage, Roast } from '@vaalitentti/shared/types';
import { SUPPORTED_LANGUAGES } from '@vaalitentti/shared/constants';
import { CandidatePhoto } from '@/components/CandidatePhoto';
import { ContentContainer } from '@/components/ContentContainer';
import { ChatTranscript } from '@/components/ChatTranscript';
import { EmptyStateNoRoast } from '@/components/EmptyStateNoRoast';
import { EmptyStateNoTentti } from '@/components/EmptyStateNoTentti';
import { VaalikoneAnswers } from '@/components/VaalikoneAnswers';
import {
  getAllCandidateSlugs,
  getCandidatePageData,
  type ExportedTranscript,
} from '@/lib/content-loader';

// Ensure i18n is initialized for server-side rendering
initI18n();

// ─── Static Generation ───────────────────────────────────────────────────────

/**
 * Generate static params for all candidates.
 * This tells Next.js to pre-render a page for each candidate slug.
 */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const slugs = await getAllCandidateSlugs();
  return slugs.map((slug) => ({ slug }));
}

/**
 * Generate SEO metadata for a candidate page.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCandidatePageData(slug);

  if (!data) {
    return { title: 'Candidate Not Found — Vaalitentti.fi' };
  }

  const fullName = `${data.candidate.firstName} ${data.candidate.lastName}`;
  const title = `${fullName} ${t('candidatePage.meta.titleSuffix')}`;
  const description = t('candidatePage.meta.description', 'en', {
    name: fullName,
    party: data.partyName,
    constituency: data.constituencyName,
  });

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'profile',
      ...(data.candidate.photoUrl ? { images: [{ url: data.candidate.photoUrl }] } : {}),
    },
  };
}

// ─── Page Component ──────────────────────────────────────────────────────────

export default async function CandidatePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCandidatePageData(slug);

  if (!data) {
    notFound();
  }

  const { candidate, roast, transcript, partyName, constituencyName } = data;
  const fullName = `${candidate.firstName} ${candidate.lastName}`;

  return (
    <div className="brutal-container py-8 md:py-12">
      {/* Navigation breadcrumbs */}
      <CandidateNavigation
        constituencySlug={candidate.constituencySlug}
        constituencyName={constituencyName}
        partySlug={candidate.partySlug}
        partyName={partyName}
      />

      {/* Header section */}
      <CandidateHeader
        fullName={fullName}
        partyName={partyName}
        constituencyName={constituencyName}
        photoUrl={candidate.photoUrl}
        incumbent={candidate.incumbent}
      />

      <hr className="brutal-divider" />

      {/* Metadata section */}
      <CandidateMetadata
        socialLinks={candidate.socialLinks}
        campaignWebsite={candidate.campaignWebsite}
        politicalHistory={candidate.politicalHistory}
        committeeMemberships={candidate.committeeMemberships}
        votingRecord={candidate.votingRecord}
      />

      {/* Roast section */}
      <RoastSection roast={roast} />

      <hr className="brutal-divider" />

      {/* Transcript section */}
      <TranscriptSection transcript={transcript} />

      <hr className="brutal-divider" />

      {/* Vaalikone answers section */}
      <VaalikoneAnswers answers={candidate.vaalikoneAnswers} />

      <hr className="brutal-divider" />

      {/* Prev/Next navigation */}
      <PrevNextNavigation
        prevCandidate={data.prevCandidate}
        nextCandidate={data.nextCandidate}
      />
    </div>
  );
}

// ─── Section Components ──────────────────────────────────────────────────────

/** Navigation links to constituency and party pages. */
function CandidateNavigation({
  constituencySlug,
  constituencyName,
  partySlug,
  partyName,
}: {
  constituencySlug: string;
  constituencyName: string;
  partySlug: string;
  partyName: string;
}) {
  return (
    <nav
      className="mb-6 flex flex-wrap items-center gap-4 text-xs uppercase tracking-wider md:text-sm"
      style={{ fontFamily: 'var(--font-body)' }}
    >
      <Link
        href={`/constituencies/${constituencySlug}`}
        className="text-brutal-muted hover:text-accent-yellow"
      >
        {t('candidatePage.navigation.backToConstituency', 'en', {
          name: constituencyName,
        })}
      </Link>
      <span className="text-brutal-gray">|</span>
      <Link
        href={`/parties/${partySlug}`}
        className="text-brutal-muted hover:text-accent-yellow"
      >
        {t('candidatePage.navigation.partyPage', 'en', { name: partyName })}
      </Link>
    </nav>
  );
}

/** Header section: name, party, constituency, photo, incumbent badge. */
function CandidateHeader({
  fullName,
  partyName,
  constituencyName,
  photoUrl,
  incumbent,
}: {
  fullName: string;
  partyName: string;
  constituencyName: string;
  photoUrl?: string;
  incumbent: boolean;
}) {
  return (
    <header className="mb-8 flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
      {/* Photo */}
      <div className="w-32 flex-shrink-0 md:w-40">
        <CandidatePhoto photoUrl={photoUrl} name={fullName} />
      </div>

      {/* Name + meta */}
      <div className="min-w-0 flex-1">
        <h1
          className="mb-3 text-3xl leading-none text-brutal-pure-white md:text-5xl"
          style={{ fontFamily: 'var(--font-heading)' }}
        >
          {fullName}
        </h1>

        <div
          className="mb-4 flex flex-wrap items-center gap-3 text-base text-brutal-muted md:text-lg"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          <span>{partyName}</span>
          <span className="text-brutal-gray">·</span>
          <span>{constituencyName}</span>
        </div>

        {incumbent && (
          <span className="brutal-badge brutal-badge-yellow">
            {t('common.meta.incumbent')}
          </span>
        )}
      </div>
    </header>
  );
}

/** Metadata section: social links, website, political history, etc. */
function CandidateMetadata({
  socialLinks,
  campaignWebsite,
  politicalHistory,
  committeeMemberships,
  votingRecord,
}: {
  socialLinks?: Record<string, string>;
  campaignWebsite?: string;
  politicalHistory?: string;
  committeeMemberships?: string[];
  votingRecord?: string;
}) {
  // Only render if at least one metadata field is present
  const hasAnyMetadata =
    socialLinks ||
    campaignWebsite ||
    politicalHistory ||
    committeeMemberships ||
    votingRecord;

  if (!hasAnyMetadata) {
    return null;
  }

  return (
    <section className="mb-8">
      <h2
        className="mb-6 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('candidatePage.metadata.title')}
      </h2>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Campaign website */}
        {campaignWebsite && (
          <MetadataField label={t('candidatePage.metadata.website')}>
            <a
              href={campaignWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-yellow hover:text-brutal-pure-white"
            >
              {campaignWebsite}
            </a>
          </MetadataField>
        )}

        {/* Social media links */}
        {socialLinks && Object.keys(socialLinks).length > 0 && (
          <MetadataField label={t('candidatePage.metadata.socialMedia')}>
            <div className="flex flex-wrap gap-3">
              {Object.entries(socialLinks).map(([platform, url]) => (
                <a
                  key={platform}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="brutal-badge brutal-badge-blue hover:text-brutal-pure-white"
                >
                  {platform}
                </a>
              ))}
            </div>
          </MetadataField>
        )}

        {/* Political history */}
        {politicalHistory && (
          <MetadataField label={t('candidatePage.metadata.politicalHistory')}>
            <p
              className="text-base leading-relaxed text-brutal-light md:text-lg"
              style={{ fontFamily: 'var(--font-body)' }}
            >
              {politicalHistory}
            </p>
          </MetadataField>
        )}

        {/* Committee memberships */}
        {committeeMemberships && committeeMemberships.length > 0 && (
          <MetadataField label={t('candidatePage.metadata.committeeMemberships')}>
            <ul className="list-inside list-disc space-y-1">
              {committeeMemberships.map((committee, index) => (
                <li
                  key={index}
                  className="text-base text-brutal-light md:text-lg"
                  style={{ fontFamily: 'var(--font-body)' }}
                >
                  {committee}
                </li>
              ))}
            </ul>
          </MetadataField>
        )}

        {/* Voting record */}
        {votingRecord && (
          <MetadataField label={t('candidatePage.metadata.votingRecord')}>
            <p
              className="text-base leading-relaxed text-brutal-light md:text-lg"
              style={{ fontFamily: 'var(--font-body)' }}
            >
              {votingRecord}
            </p>
          </MetadataField>
        )}
      </div>
    </section>
  );
}

/** A single metadata field with a label. */
function MetadataField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-l-[3px] border-brutal-gray pl-4">
      <h3
        className="mb-2 text-xs uppercase tracking-wider text-brutal-muted"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {label}
      </h3>
      {children}
    </div>
  );
}

/** Roast section: displays the AI roast or empty state. */
function RoastSection({ roast }: { roast: Roast | null }) {
  return (
    <section className="mb-8">
      {roast ? (
        <ContentContainer
          variant="roast"
          title={t('candidatePage.roast.title')}
          subtitle={t('candidatePage.roast.generatedBy')}
        >
          {/* Render roast content with paragraph breaks */}
          {roast.content
            .split('\n\n')
            .filter((p) => p.trim())
            .map((paragraph, index) => (
              <p key={index} className="mb-4 last:mb-0">
                {paragraph.trim()}
              </p>
            ))}
        </ContentContainer>
      ) : (
        <EmptyStateNoRoast />
      )}
    </section>
  );
}

/** Transcript section: displays the tentti transcript or empty state. */
function TranscriptSection({
  transcript,
}: {
  transcript: ExportedTranscript | null;
}) {
  if (!transcript) {
    return (
      <section className="mb-8">
        <EmptyStateNoTentti />
      </section>
    );
  }

  // Convert ExportedMessage[] to ChatMessage[] for the ChatTranscript component
  const chatMessages: ChatMessage[] = transcript.messages.map((msg, index) => ({
    id: `${transcript.sessionId}-${index}`,
    sessionId: transcript.sessionId,
    role: msg.role,
    content: msg.content,
    timestamp: msg.timestamp,
  }));

  // Build the session metadata subtitle
  const metadataLines = buildTranscriptMetadata(transcript);

  return (
    <section className="mb-8">
      <ContentContainer
        variant="transcript"
        title={t('candidatePage.transcript.title')}
        subtitle={metadataLines}
      >
        <ChatTranscript messages={chatMessages} />
      </ContentContainer>
    </section>
  );
}

/** Build a human-readable summary of transcript session metadata. */
function buildTranscriptMetadata(transcript: ExportedTranscript): string {
  const parts: string[] = [];

  // Message count
  parts.push(
    t('candidatePage.transcript.messageCount', 'en', {
      count: transcript.messages.length,
    }),
  );

  // How it ended
  const reason = transcript.metadata.finalizationReason;
  if (reason === 'candidate') {
    parts.push(t('candidatePage.transcript.endedByCandidate'));
  } else if (reason === 'timeout-response') {
    parts.push(t('candidatePage.transcript.endedByTimeout'));
  } else if (reason === 'timeout-hard-limit') {
    parts.push(t('candidatePage.transcript.endedByHardLimit'));
  }

  // Language
  const langCode = transcript.metadata.language;
  const langDef = SUPPORTED_LANGUAGES[langCode as keyof typeof SUPPORTED_LANGUAGES];
  if (langDef) {
    parts.push(`${t('candidatePage.transcript.language')}: ${langDef.englishName}`);
  }

  // Started date
  if (transcript.metadata.createdAt) {
    try {
      const date = new Date(transcript.metadata.createdAt);
      if (!isNaN(date.getTime())) {
        parts.push(
          t('candidatePage.transcript.startedAt', 'en', {
            date: date.toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            }),
          }),
        );
      }
    } catch {
      // Skip if date is unparseable
    }
  }

  // Finalized date
  if (transcript.metadata.finalizedAt) {
    try {
      const date = new Date(transcript.metadata.finalizedAt);
      if (!isNaN(date.getTime())) {
        parts.push(
          t('candidatePage.transcript.finalizedAt', 'en', {
            date: date.toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            }),
          }),
        );
      }
    } catch {
      // Skip if date is unparseable
    }
  }

  return parts.join(' · ');
}

/** Previous/next candidate navigation within the constituency. */
function PrevNextNavigation({
  prevCandidate,
  nextCandidate,
}: {
  prevCandidate: { slug: string; name: string } | null;
  nextCandidate: { slug: string; name: string } | null;
}) {
  if (!prevCandidate && !nextCandidate) {
    return null;
  }

  return (
    <nav
      className="flex items-center justify-between py-4"
      aria-label="Candidate navigation"
    >
      {prevCandidate ? (
        <Link
          href={`/candidates/${prevCandidate.slug}`}
          className="group flex items-center gap-2 text-brutal-muted hover:text-accent-yellow"
        >
          <span
            className="text-sm uppercase tracking-wider md:text-base"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {t('candidatePage.navigation.previousCandidate')}
          </span>
          <span
            className="hidden text-xs text-brutal-muted group-hover:text-accent-yellow md:inline"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {prevCandidate.name}
          </span>
        </Link>
      ) : (
        <div />
      )}

      {nextCandidate ? (
        <Link
          href={`/candidates/${nextCandidate.slug}`}
          className="group flex items-center gap-2 text-brutal-muted hover:text-accent-yellow"
        >
          <span
            className="hidden text-xs text-brutal-muted group-hover:text-accent-yellow md:inline"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {nextCandidate.name}
          </span>
          <span
            className="text-sm uppercase tracking-wider md:text-base"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {t('candidatePage.navigation.nextCandidate')}
          </span>
        </Link>
      ) : (
        <div />
      )}
    </nav>
  );
}
