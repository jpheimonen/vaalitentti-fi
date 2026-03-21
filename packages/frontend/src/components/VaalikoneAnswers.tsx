'use client';

import { useState } from 'react';
import type { VaalikoneAnswer } from '@vaalitentti/shared/types';
import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * Props for the VaalikoneAnswers component.
 */
export interface VaalikoneAnswersProps {
  /** The candidate's vaalikone answers. */
  answers: VaalikoneAnswer[];
}

/** Number of answers to show initially before "show all" toggle. */
const INITIAL_DISPLAY_COUNT = 3;

/**
 * Vaalikone answers section — displays candidate's answers with question text
 * and optional justifications.
 *
 * Shows a limited set initially with a toggle to show all answers.
 * Visually less prominent than roast/transcript sections.
 */
export function VaalikoneAnswers({ answers }: VaalikoneAnswersProps) {
  const [showAll, setShowAll] = useState(false);

  if (answers.length === 0) {
    return null;
  }

  const displayedAnswers = showAll ? answers : answers.slice(0, INITIAL_DISPLAY_COUNT);
  const hasMore = answers.length > INITIAL_DISPLAY_COUNT;

  return (
    <section className="mt-8">
      <h2
        className="mb-6 text-2xl text-brutal-pure-white md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('candidatePage.vaalikone.title')}
      </h2>

      <div className="space-y-4">
        {displayedAnswers.map((answer, index) => (
          <VaalikoneAnswerItem key={index} answer={answer} index={index} />
        ))}
      </div>

      {hasMore && (
        <button
          onClick={() => setShowAll(!showAll)}
          className="mt-6 border-[2px] border-brutal-gray px-6 py-3 text-sm uppercase tracking-wider text-brutal-muted transition-colors hover:border-accent-yellow hover:text-accent-yellow"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {showAll
            ? t('candidatePage.vaalikone.hideAnswers')
            : t('candidatePage.vaalikone.showAll', 'en', {
                count: answers.length,
              })}
        </button>
      )}
    </section>
  );
}

/**
 * A single vaalikone answer with question text and optional justification.
 */
function VaalikoneAnswerItem({
  answer,
  index,
}: {
  answer: VaalikoneAnswer;
  index: number;
}) {
  return (
    <div className="border-l-[3px] border-brutal-gray bg-brutal-darker p-4 md:p-6">
      {/* Question number and text */}
      <div className="mb-3">
        <span
          className="mr-2 text-xs uppercase tracking-wider text-brutal-muted"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          Q{index + 1}
        </span>
        <span
          className="text-base text-brutal-light md:text-lg"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {answer.questionText}
        </span>
      </div>

      {/* Answer value */}
      <div className="mb-2 flex items-center gap-3">
        <span
          className="text-xs uppercase tracking-wider text-brutal-muted"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('candidatePage.vaalikone.answer')}:
        </span>
        <span
          className="brutal-badge brutal-badge-yellow"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {answer.answer}
        </span>
      </div>

      {/* Optional justification */}
      {answer.justification && (
        <div className="mt-3 border-t-[2px] border-brutal-gray pt-3">
          <p
            className="text-sm leading-relaxed text-brutal-muted md:text-base"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {answer.justification}
          </p>
        </div>
      )}
    </div>
  );
}
