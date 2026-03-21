import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CandidateCard } from '../CandidateCard';
import type { Candidate } from '@vaalitentti/shared/types';

// Mock next/link to render a plain anchor
vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const baseCandidate: Candidate = {
  firstName: 'Matti',
  lastName: 'Meikäläinen',
  slug: 'matti-meikalainen',
  partySlug: 'sdp',
  constituencySlug: 'helsinki',
  incumbent: false,
  vaalikoneAnswers: [],
};

describe('CandidateCard', () => {
  it('displays the candidate name, party, and constituency', () => {
    render(
      <CandidateCard
        candidate={baseCandidate}
        partyName="SDP"
        constituencyName="Helsinki"
        hasRoast={false}
        hasTranscript={false}
      />,
    );

    expect(screen.getByText('Matti Meikäläinen')).toBeDefined();
    expect(screen.getByText('SDP · Helsinki')).toBeDefined();
  });

  it('links to the candidate page', () => {
    render(
      <CandidateCard
        candidate={baseCandidate}
        partyName="SDP"
        constituencyName="Helsinki"
        hasRoast={false}
        hasTranscript={false}
      />,
    );

    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/candidates/matti-meikalainen');
  });

  it('shows roast badge when candidate has been roasted', () => {
    render(
      <CandidateCard
        candidate={baseCandidate}
        partyName="SDP"
        constituencyName="Helsinki"
        hasRoast={true}
        hasTranscript={false}
      />,
    );

    expect(screen.getByText('🔥 Roasted')).toBeDefined();
  });

  it('shows transcript badge when candidate has a transcript', () => {
    render(
      <CandidateCard
        candidate={baseCandidate}
        partyName="SDP"
        constituencyName="Helsinki"
        hasRoast={false}
        hasTranscript={true}
      />,
    );

    expect(screen.getByText('💬 Tentti done')).toBeDefined();
  });

  it('shows incumbent badge for incumbent candidates', () => {
    const incumbent = { ...baseCandidate, incumbent: true };
    render(
      <CandidateCard
        candidate={incumbent}
        partyName="SDP"
        constituencyName="Helsinki"
        hasRoast={false}
        hasTranscript={false}
      />,
    );

    expect(screen.getByText('Incumbent')).toBeDefined();
  });

  it('shows placeholder when no photo is available', () => {
    render(
      <CandidateCard
        candidate={baseCandidate}
        partyName="SDP"
        constituencyName="Helsinki"
        hasRoast={false}
        hasTranscript={false}
      />,
    );

    // Initials fallback should render "MM"
    expect(screen.getByText('MM')).toBeDefined();
  });
});
