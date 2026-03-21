import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PartyCard } from '../PartyCard';
import type { Party } from '@vaalitentti/shared/types';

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

const sdp: Party = {
  name: 'Suomen Sosialidemokraattinen Puolue',
  abbreviation: 'SDP',
  slug: 'sdp',
};

describe('PartyCard', () => {
  it('displays party abbreviation, name, and candidate count', () => {
    render(<PartyCard party={sdp} candidateCount={42} hasPartyRoast={false} />);

    expect(screen.getByText('SDP')).toBeDefined();
    expect(screen.getByText('Suomen Sosialidemokraattinen Puolue')).toBeDefined();
    expect(screen.getByText('42 candidates')).toBeDefined();
  });

  it('links to the party page', () => {
    render(<PartyCard party={sdp} candidateCount={42} hasPartyRoast={false} />);

    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/parties/sdp');
  });

  it('shows roast badge when party has been roasted', () => {
    render(<PartyCard party={sdp} candidateCount={42} hasPartyRoast={true} />);

    expect(screen.getByText('🔥 Roasted')).toBeDefined();
  });
});
