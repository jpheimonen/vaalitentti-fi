import { describe, it, expect, afterEach } from 'vitest';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

import {
  loadPersonalityConfig,
  resolvePersonalityConfig,
  DEFAULT_PERSONALITY_CONFIG_PATH,
} from './personality-loader.js';
import { FileNotFoundError, MissingFieldError, InvalidFieldTypeError } from './errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const FIXTURES = join(__dirname, '__fixtures__');
const VALID = join(FIXTURES, 'valid');
const INVALID = join(FIXTURES, 'invalid');

// ─── loadPersonalityConfig ───────────────────────────────────────────

describe('loadPersonalityConfig', () => {
  it('loads a valid personality config with all sections populated', async () => {
    const config = await loadPersonalityConfig(join(VALID, 'personality-default.yml'));

    expect(config.name).toBe('Test Griller');
    expect(config.description).toBe('A test personality for unit tests.');
    expect(config.systemPromptTemplate).toContain('{{candidateName}}');
    expect(config.systemPromptTemplate).toContain('{{vaalikoneAnswers}}');
    expect(config.systemPromptTemplate).toContain('{{candidateMetadata}}');

    // Tone
    expect(config.tone.style).toBe('aggressive');
    expect(config.tone.formality).toBe('informal');
    expect(config.tone.directness).toBe('confrontational');

    // Grilling rules
    expect(config.grillingRules).toHaveLength(2);
    expect(config.grillingRules[0]!.id).toBe('find-contradictions');
    expect(config.grillingRules[0]!.description).toContain('contradictions');
    expect(config.grillingRules[1]!.id).toBe('press-on-specifics');

    // Guardrails
    expect(config.guardrails).toHaveLength(2);
    expect(config.guardrails[0]!.id).toBe('no-personal-attacks');
    expect(config.guardrails[1]!.id).toBe('policy-focus');
  });

  it('throws FileNotFoundError for non-existent config files', async () => {
    await expect(
      loadPersonalityConfig(join(VALID, 'does-not-exist.yml')),
    ).rejects.toThrow(FileNotFoundError);
  });

  it('throws MissingFieldError when required fields are missing', async () => {
    await expect(
      loadPersonalityConfig(join(INVALID, 'personality-missing-fields.yml')),
    ).rejects.toThrow(MissingFieldError);
  });

  it('throws InvalidFieldTypeError when fields have wrong types', async () => {
    await expect(
      loadPersonalityConfig(join(INVALID, 'personality-wrong-types.yml')),
    ).rejects.toThrow(InvalidFieldTypeError);
  });

  it('throws an error when the system prompt template is missing required placeholders', async () => {
    await expect(
      loadPersonalityConfig(join(INVALID, 'personality-missing-placeholders.yml')),
    ).rejects.toThrow(/missing required placeholder/i);
  });

  it('error messages indicate what is wrong', async () => {
    try {
      await loadPersonalityConfig(join(INVALID, 'personality-missing-fields.yml'));
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as Error).message).toContain('Missing required field');
    }
  });

  it('validates that prompt template contains specific required placeholders', async () => {
    try {
      await loadPersonalityConfig(join(INVALID, 'personality-missing-placeholders.yml'));
      expect.fail('Should have thrown');
    } catch (err) {
      const message = (err as Error).message;
      expect(message).toContain('{{vaalikoneAnswers}}');
      expect(message).toContain('{{candidateMetadata}}');
    }
  });

  it('loads the default personality config successfully', async () => {
    const config = await loadPersonalityConfig(DEFAULT_PERSONALITY_CONFIG_PATH);

    expect(config.name).toBe('Aggressive Political Griller');
    expect(config.systemPromptTemplate).toContain('{{candidateName}}');
    expect(config.systemPromptTemplate).toContain('{{vaalikoneAnswers}}');
    expect(config.systemPromptTemplate).toContain('{{candidateMetadata}}');
    expect(config.tone.style).toBe('aggressive');
    expect(config.grillingRules.length).toBeGreaterThan(0);
    expect(config.guardrails.length).toBeGreaterThan(0);
  });

  it('default config includes guardrails that prohibit personal attacks', async () => {
    const config = await loadPersonalityConfig(DEFAULT_PERSONALITY_CONFIG_PATH);

    const noPersonalAttacks = config.guardrails.find(
      (g) => g.id === 'no-personal-attacks',
    );
    expect(noPersonalAttacks).toBeDefined();
    expect(noPersonalAttacks!.description).toContain('personal attack');

    const policyFocus = config.guardrails.find((g) => g.id === 'policy-focus');
    expect(policyFocus).toBeDefined();
    expect(policyFocus!.description).toContain('political positions');
  });

  it('loading a different config produces different personality', async () => {
    const defaultConfig = await loadPersonalityConfig(
      join(VALID, 'personality-default.yml'),
    );
    const altConfig = await loadPersonalityConfig(
      join(VALID, 'personality-alternative.yml'),
    );

    expect(defaultConfig.name).not.toBe(altConfig.name);
    expect(defaultConfig.tone.style).not.toBe(altConfig.tone.style);
    expect(defaultConfig.systemPromptTemplate).not.toBe(altConfig.systemPromptTemplate);
    expect(defaultConfig.grillingRules[0]!.id).not.toBe(altConfig.grillingRules[0]!.id);
  });

  it('includes extra tone parameters beyond the required three', async () => {
    const config = await loadPersonalityConfig(DEFAULT_PERSONALITY_CONFIG_PATH);

    // Default config has humor and theatricality
    expect(config.tone.humor).toBe('sardonic');
    expect(config.tone.theatricality).toBe('high');
  });
});

// ─── resolvePersonalityConfig ────────────────────────────────────────

describe('resolvePersonalityConfig', () => {
  afterEach(() => {
    delete process.env.VAALITENTTI_PERSONALITY_CONFIG;
  });

  it('returns the override config when an override path is provided', async () => {
    const overridePath = join(VALID, 'personality-alternative.yml');
    const config = await resolvePersonalityConfig(overridePath);

    expect(config.name).toBe('Friendly Interviewer');
    expect(config.tone.style).toBe('supportive');
  });

  it('falls back to the default config when no override is provided', async () => {
    const config = await resolvePersonalityConfig();

    expect(config.name).toBe('Aggressive Political Griller');
  });

  it('throws FileNotFoundError when override path is provided but file does not exist', async () => {
    await expect(
      resolvePersonalityConfig('/nonexistent/path/personality.yml'),
    ).rejects.toThrow(FileNotFoundError);
  });

  it('reads override path from VAALITENTTI_PERSONALITY_CONFIG env var', async () => {
    process.env.VAALITENTTI_PERSONALITY_CONFIG = join(
      VALID,
      'personality-alternative.yml',
    );
    const config = await resolvePersonalityConfig();

    expect(config.name).toBe('Friendly Interviewer');
  });

  it('explicit override path takes priority over env var', async () => {
    process.env.VAALITENTTI_PERSONALITY_CONFIG = join(
      VALID,
      'personality-alternative.yml',
    );
    const config = await resolvePersonalityConfig(
      join(VALID, 'personality-default.yml'),
    );

    expect(config.name).toBe('Test Griller');
  });

  it('throws FileNotFoundError when env var points to non-existent file', async () => {
    process.env.VAALITENTTI_PERSONALITY_CONFIG = '/nonexistent/path.yml';
    await expect(resolvePersonalityConfig()).rejects.toThrow(FileNotFoundError);
  });
});
