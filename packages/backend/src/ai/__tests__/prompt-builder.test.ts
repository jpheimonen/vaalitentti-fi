/**
 * Tests for the system prompt builder.
 *
 * Verifies that the prompt construction is deterministic and correctly
 * injects candidate data, personality config, and language into the template.
 *
 * Pure unit tests — no database or LLM calls needed.
 */

import { describe, it, expect } from 'vitest';
import type { Candidate, AIPersonalityConfig } from '@vaalitentti/shared';
import { buildSystemPrompt, type PromptContext } from '../prompt-builder.js';

// ─── Test Fixtures ──────────────────────────────────────────────────────────────

function makeTestPersonality(): AIPersonalityConfig {
  return {
    name: 'Test Griller',
    description: 'A test personality for unit tests.',
    systemPromptTemplate:
      'You are interviewing {{candidateName}}, running in {{constituencyName}} for {{partyName}}.\n\n' +
      'Vaalikone answers:\n{{vaalikoneAnswers}}\n\n' +
      'Metadata:\n{{candidateMetadata}}\n\n' +
      'GRILLING RULES:\n{{grillingRules}}\n\n' +
      'GUARDRAILS:\n{{guardrails}}\n\n' +
      'Conduct in {{language}}.',
    tone: {
      style: 'aggressive',
      formality: 'informal',
      directness: 'confrontational',
    },
    grillingRules: [
      { id: 'find-contradictions', description: 'Look for contradictions.' },
      { id: 'challenge-vague', description: 'Challenge vague answers.' },
    ],
    guardrails: [
      { id: 'no-personal-attacks', description: 'Never make personal attacks.' },
      { id: 'policy-focus', description: 'Stay on policy.' },
    ],
  };
}

function makeTestCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    firstName: 'Matti',
    lastName: 'Virtanen',
    slug: 'matti-virtanen',
    partySlug: 'sdp',
    constituencySlug: 'helsinki',
    incumbent: true,
    vaalikoneAnswers: [
      {
        questionText: 'Should taxes be raised?',
        answer: 4,
        justification: 'We need more public services.',
      },
      {
        questionText: 'Should NATO membership be pursued?',
        answer: 'Täysin samaa mieltä',
      },
    ],
    politicalHistory: 'City council member 2017-2021, MP since 2021.',
    committeeMemberships: ['Finance Committee', 'Social Affairs Committee'],
    votingRecord: 'Voted for healthcare reform, against budget cuts.',
    campaignWebsite: 'https://matti-virtanen.fi',
    socialLinks: {
      twitter: 'https://twitter.com/mattivirtanen',
      instagram: 'https://instagram.com/mattivirtanen',
    },
    ...overrides,
  };
}

function makePromptContext(overrides: Partial<PromptContext> = {}): PromptContext {
  return {
    personality: makeTestPersonality(),
    candidate: makeTestCandidate(),
    language: 'fi',
    isOpening: false,
    ...overrides,
  };
}

// ─── Tests ──────────────────────────────────────────────────────────────────────

describe('buildSystemPrompt', () => {
  it('replaces candidateName placeholder with full name', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('Matti Virtanen');
    expect(prompt).not.toContain('{{candidateName}}');
  });

  it('replaces partyName placeholder with party slug', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('sdp');
    expect(prompt).not.toContain('{{partyName}}');
  });

  it('replaces constituencyName placeholder', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('helsinki');
    expect(prompt).not.toContain('{{constituencyName}}');
  });

  it('includes vaalikone answers with question text and answers', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('Should taxes be raised?');
    expect(prompt).toContain('4');
    expect(prompt).toContain('Should NATO membership be pursued?');
    expect(prompt).toContain('Täysin samaa mieltä');
  });

  it('includes justifications when present', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('We need more public services.');
  });

  it('includes candidate metadata: incumbent status', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('Incumbent: Yes');
  });

  it('includes candidate metadata: political history', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('City council member 2017-2021');
  });

  it('includes candidate metadata: committee memberships', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('Finance Committee');
    expect(prompt).toContain('Social Affairs Committee');
  });

  it('includes candidate metadata: voting record', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('Voted for healthcare reform');
  });

  it('includes candidate metadata: campaign website', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('https://matti-virtanen.fi');
  });

  it('includes candidate metadata: social links', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('twitter: https://twitter.com/mattivirtanen');
  });

  it('includes grilling rules', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('[find-contradictions]');
    expect(prompt).toContain('Look for contradictions.');
    expect(prompt).toContain('[challenge-vague]');
    expect(prompt).toContain('Challenge vague answers.');
  });

  it('includes guardrails', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).toContain('[no-personal-attacks]');
    expect(prompt).toContain('Never make personal attacks.');
    expect(prompt).toContain('[policy-focus]');
    expect(prompt).toContain('Stay on policy.');
  });

  it('replaces language placeholder with English name for Finnish', () => {
    const prompt = buildSystemPrompt(makePromptContext({ language: 'fi' }));
    expect(prompt).toContain('Finnish');
    expect(prompt).not.toContain('{{language}}');
  });

  it('replaces language placeholder with English name for English', () => {
    const prompt = buildSystemPrompt(makePromptContext({ language: 'en' }));
    expect(prompt).toContain('English');
  });

  it('adds opening instruction when isOpening is true', () => {
    const prompt = buildSystemPrompt(makePromptContext({ isOpening: true }));
    expect(prompt).toContain('OPENING INSTRUCTION');
    expect(prompt).toContain('Introduce yourself briefly');
    expect(prompt).toContain('opening question');
  });

  it('does NOT add opening instruction when isOpening is false', () => {
    const prompt = buildSystemPrompt(makePromptContext({ isOpening: false }));
    expect(prompt).not.toContain('OPENING INSTRUCTION');
  });

  it('is deterministic — same inputs produce same output', () => {
    const context = makePromptContext();
    const prompt1 = buildSystemPrompt(context);
    const prompt2 = buildSystemPrompt(context);
    expect(prompt1).toBe(prompt2);
  });

  it('handles candidate with no optional metadata', () => {
    const candidate = makeTestCandidate({
      incumbent: false,
      politicalHistory: undefined,
      committeeMemberships: undefined,
      votingRecord: undefined,
      campaignWebsite: undefined,
      socialLinks: undefined,
    });

    const prompt = buildSystemPrompt(makePromptContext({ candidate }));

    expect(prompt).toContain('Incumbent: No');
    expect(prompt).not.toContain('Political history:');
    expect(prompt).not.toContain('Committee memberships:');
    expect(prompt).not.toContain('Voting record:');
    expect(prompt).not.toContain('Campaign website:');
    expect(prompt).not.toContain('Social media:');
  });

  it('handles candidate with empty vaalikone answers', () => {
    const candidate = makeTestCandidate({ vaalikoneAnswers: [] });
    const prompt = buildSystemPrompt(makePromptContext({ candidate }));
    expect(prompt).toContain('No vaalikone answers available');
  });

  it('handles vaalikone answers without justification', () => {
    const candidate = makeTestCandidate({
      vaalikoneAnswers: [
        { questionText: 'Test question?', answer: 3 },
      ],
    });
    const prompt = buildSystemPrompt(makePromptContext({ candidate }));
    expect(prompt).toContain('Test question?');
    expect(prompt).toContain('3');
    expect(prompt).not.toContain('Justification');
  });

  it('ensures no template placeholders remain in the output', () => {
    const prompt = buildSystemPrompt(makePromptContext());
    expect(prompt).not.toContain('{{');
    expect(prompt).not.toContain('}}');
  });
});
