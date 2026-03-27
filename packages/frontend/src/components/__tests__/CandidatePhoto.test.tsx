import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CandidatePhoto } from '../CandidatePhoto';

describe('CandidatePhoto', () => {
  it('renders image when photoUrl is provided', () => {
    render(<CandidatePhoto photoUrl="https://example.com/photo.jpg" name="Matti Meikäläinen" />);

    const img = screen.getByRole('img');
    expect(img.getAttribute('src')).toBe('https://example.com/photo.jpg');
    expect(img.getAttribute('alt')).toBe('Matti Meikäläinen');
  });

  it('renders initials placeholder when no photo', () => {
    render(<CandidatePhoto name="Matti Meikäläinen" />);

    expect(screen.getByText('MM')).toBeDefined();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('handles single-name candidates', () => {
    render(<CandidatePhoto name="Matti" />);

    expect(screen.getByText('M')).toBeDefined();
  });
});
