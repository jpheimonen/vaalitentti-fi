import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { VaalikoneAnswers } from '../VaalikoneAnswers';
import type { VaalikoneAnswer } from '@vaalitentti/shared/types';

const sampleAnswers: VaalikoneAnswer[] = [
  {
    questionText: 'Should defense spending increase?',
    answer: 5,
    justification: 'Security environment has fundamentally changed.',
  },
  {
    questionText: 'Should taxes on high earners increase?',
    answer: 1,
    justification: 'High taxes drive talent abroad.',
  },
  {
    questionText: 'Should nuclear power be expanded?',
    answer: 5,
  },
  {
    questionText: 'Should immigration be restricted further?',
    answer: 3,
    justification: 'Work-based immigration should be easier.',
  },
  {
    questionText: 'Should Finland aim for carbon neutrality before 2035?',
    answer: 3,
  },
];

describe('VaalikoneAnswers', () => {
  it('renders nothing when answers array is empty', () => {
    const { container } = render(<VaalikoneAnswers answers={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('displays the section title', () => {
    render(<VaalikoneAnswers answers={sampleAnswers} />);
    expect(screen.getByText('Vaalikone Answers')).toBeDefined();
  });

  it('shows only the first 3 answers initially', () => {
    render(<VaalikoneAnswers answers={sampleAnswers} />);

    // First 3 should be visible
    expect(screen.getByText('Should defense spending increase?')).toBeDefined();
    expect(screen.getByText('Should taxes on high earners increase?')).toBeDefined();
    expect(screen.getByText('Should nuclear power be expanded?')).toBeDefined();

    // 4th and 5th should not be visible
    expect(screen.queryByText('Should immigration be restricted further?')).toBeNull();
    expect(screen.queryByText('Should Finland aim for carbon neutrality before 2035?')).toBeNull();
  });

  it('displays the show all button with correct count', () => {
    render(<VaalikoneAnswers answers={sampleAnswers} />);
    expect(screen.getByText('Show all 5 answers')).toBeDefined();
  });

  it('shows all answers when "show all" is clicked', () => {
    render(<VaalikoneAnswers answers={sampleAnswers} />);

    fireEvent.click(screen.getByText('Show all 5 answers'));

    // Now all 5 should be visible
    expect(screen.getByText('Should immigration be restricted further?')).toBeDefined();
    expect(screen.getByText('Should Finland aim for carbon neutrality before 2035?')).toBeDefined();
  });

  it('hides answers when "hide answers" is clicked', () => {
    render(<VaalikoneAnswers answers={sampleAnswers} />);

    // Expand
    fireEvent.click(screen.getByText('Show all 5 answers'));
    expect(screen.getByText('Hide answers')).toBeDefined();

    // Collapse
    fireEvent.click(screen.getByText('Hide answers'));
    expect(screen.queryByText('Should immigration be restricted further?')).toBeNull();
  });

  it('does not show toggle when 3 or fewer answers', () => {
    const fewAnswers = sampleAnswers.slice(0, 3);
    render(<VaalikoneAnswers answers={fewAnswers} />);

    expect(screen.queryByText(/Show all/)).toBeNull();
    expect(screen.queryByText('Hide answers')).toBeNull();
  });

  it('displays answer values', () => {
    render(<VaalikoneAnswers answers={sampleAnswers.slice(0, 1)} />);
    expect(screen.getByText('5')).toBeDefined();
  });

  it('displays justification when present', () => {
    render(<VaalikoneAnswers answers={sampleAnswers.slice(0, 1)} />);
    expect(
      screen.getByText('Security environment has fundamentally changed.'),
    ).toBeDefined();
  });

  it('omits justification when absent', () => {
    // Third answer has no justification
    render(<VaalikoneAnswers answers={[sampleAnswers[2]!]} />);
    expect(screen.getByText('Should nuclear power be expanded?')).toBeDefined();
    // No justification text should appear
    expect(screen.queryByText('Security environment')).toBeNull();
  });

  it('renders question numbers', () => {
    render(<VaalikoneAnswers answers={sampleAnswers.slice(0, 3)} />);
    expect(screen.getByText('Q1')).toBeDefined();
    expect(screen.getByText('Q2')).toBeDefined();
    expect(screen.getByText('Q3')).toBeDefined();
  });
});
