import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { EmptyStateNoRoast } from '../EmptyStateNoRoast';
import { EmptyStateNoTentti } from '../EmptyStateNoTentti';
import { EmptyStateNoPartyRoast } from '../EmptyStateNoPartyRoast';

describe('EmptyStateNoRoast', () => {
  it('renders the on-brand empty state with i18n text', () => {
    render(<EmptyStateNoRoast />);

    expect(screen.getByText('NOT YET ROASTED')).toBeDefined();
    expect(screen.getByText('Their turn is coming.')).toBeDefined();
  });
});

describe('EmptyStateNoTentti', () => {
  it('renders the on-brand empty state with i18n text', () => {
    render(<EmptyStateNoTentti />);

    expect(screen.getByText('NO TENTTI YET')).toBeDefined();
    expect(screen.getByText('The AI is waiting.')).toBeDefined();
  });
});

describe('EmptyStateNoPartyRoast', () => {
  it('renders the on-brand empty state with i18n text', () => {
    render(<EmptyStateNoPartyRoast />);

    expect(screen.getByText('NO PARTY ROAST YET')).toBeDefined();
    expect(screen.getByText('The whole party will face the heat soon.')).toBeDefined();
  });
});
