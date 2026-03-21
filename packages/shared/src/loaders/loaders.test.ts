import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

import { loadCandidate, loadAllCandidates } from './candidate-loader.js';
import { loadParty, loadAllParties } from './party-loader.js';
import { loadConstituency, loadAllConstituencies } from './constituency-loader.js';
import { loadRoast, loadAllRoasts } from './roast-loader.js';
import { validateCrossReferences } from './cross-reference.js';
import { readYamlFile } from './yaml-utils.js';
import {
  FileNotFoundError,
  YamlSyntaxError,
  MissingFieldError,
  InvalidFieldTypeError,
  CrossReferenceError,
} from './errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const FIXTURES = join(__dirname, '__fixtures__');
const VALID = join(FIXTURES, 'valid');
const INVALID = join(FIXTURES, 'invalid');

// ─── YAML parsing foundation ────────────────────────────────────────

describe('readYamlFile', () => {
  it('parses a valid YAML file into an object', async () => {
    const result = await readYamlFile(join(VALID, 'party-sdp.yml'));
    expect(result).toEqual({
      name: 'Suomen Sosialidemokraattinen Puolue',
      abbreviation: 'SDP',
      slug: 'sdp',
      metadata: {
        founded: 1899,
        ideology: 'Social democracy',
        seats: 40,
      },
    });
  });

  it('throws FileNotFoundError for non-existent files', async () => {
    await expect(readYamlFile(join(VALID, 'does-not-exist.yml'))).rejects.toThrow(
      FileNotFoundError,
    );
  });

  it('throws FileNotFoundError with file path in message', async () => {
    const path = join(VALID, 'does-not-exist.yml');
    await expect(readYamlFile(path)).rejects.toThrow('File not found');
  });

  it('throws YamlSyntaxError for malformed YAML', async () => {
    await expect(readYamlFile(join(INVALID, 'malformed-yaml.yml'))).rejects.toThrow(
      YamlSyntaxError,
    );
  });

  it('includes file path in YamlSyntaxError message', async () => {
    const path = join(INVALID, 'malformed-yaml.yml');
    await expect(readYamlFile(path)).rejects.toThrow('Invalid YAML syntax');
  });
});

// ─── Candidate loader ───────────────────────────────────────────────

describe('loadCandidate', () => {
  it('loads a valid candidate with all fields', async () => {
    const candidate = await loadCandidate(join(VALID, 'candidate-sanna-marin.yml'));

    expect(candidate.firstName).toBe('Sanna');
    expect(candidate.lastName).toBe('Marin');
    expect(candidate.slug).toBe('sanna-marin');
    expect(candidate.photoUrl).toBe('https://example.com/photos/sanna-marin.jpg');
    expect(candidate.partySlug).toBe('sdp');
    expect(candidate.constituencySlug).toBe('pirkanmaa');
    expect(candidate.incumbent).toBe(true);
    expect(candidate.socialLinks).toEqual({
      twitter: 'https://twitter.com/MarinSanna',
      instagram: 'https://instagram.com/sannamarin',
    });
    expect(candidate.campaignWebsite).toBe('https://sannamarin.fi');
    expect(candidate.politicalHistory).toContain('Prime Minister');
    expect(candidate.committeeMemberships).toEqual([
      'Foreign Affairs Committee',
      'Finance Committee',
    ]);
    expect(candidate.votingRecord).toContain('NATO');
    expect(candidate.vaalikoneAnswers).toHaveLength(3);
    expect(candidate.vaalikoneAnswers[0]).toEqual({
      questionText: 'Should Finland increase defense spending?',
      answer: 4,
      justification: "Finland's security environment has changed fundamentally.",
    });
    expect(candidate.vaalikoneAnswers[1]).toEqual({
      questionText: 'Should income tax be raised for high earners?',
      answer: 'Täysin samaa mieltä',
      justification: undefined,
    });
  });

  it('loads a minimal valid candidate (only required fields)', async () => {
    const candidate = await loadCandidate(join(VALID, 'candidate-petteri-orpo.yml'));

    expect(candidate.firstName).toBe('Petteri');
    expect(candidate.lastName).toBe('Orpo');
    expect(candidate.slug).toBe('petteri-orpo');
    expect(candidate.partySlug).toBe('kok');
    expect(candidate.constituencySlug).toBe('varsinais-suomi');
    expect(candidate.incumbent).toBe(true);
    expect(candidate.vaalikoneAnswers).toHaveLength(2);
    // Optional fields should be undefined
    expect(candidate.photoUrl).toBeUndefined();
    expect(candidate.socialLinks).toBeUndefined();
    expect(candidate.campaignWebsite).toBeUndefined();
    expect(candidate.politicalHistory).toBeUndefined();
    expect(candidate.committeeMemberships).toBeUndefined();
    expect(candidate.votingRecord).toBeUndefined();
  });

  it('throws MissingFieldError when required field is missing', async () => {
    await expect(loadCandidate(join(INVALID, 'candidate-missing-fields.yml'))).rejects.toThrow(
      MissingFieldError,
    );
  });

  it('names the missing field and file path in the error', async () => {
    const filePath = join(INVALID, 'candidate-missing-fields.yml');
    try {
      await loadCandidate(filePath);
      expect.fail('Expected MissingFieldError');
    } catch (err) {
      expect(err).toBeInstanceOf(MissingFieldError);
      const error = err as MissingFieldError;
      expect(error.fieldName).toBe('partySlug');
      expect(error.filePath).toContain('candidate-missing-fields.yml');
      expect(error.message).toContain('partySlug');
    }
  });

  it('throws InvalidFieldTypeError when a field has wrong type', async () => {
    await expect(loadCandidate(join(INVALID, 'candidate-wrong-types.yml'))).rejects.toThrow(
      InvalidFieldTypeError,
    );
  });

  it('reports expected vs actual type in error message', async () => {
    const filePath = join(INVALID, 'candidate-wrong-types.yml');
    try {
      await loadCandidate(filePath);
      expect.fail('Expected InvalidFieldTypeError');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidFieldTypeError);
      const error = err as InvalidFieldTypeError;
      expect(error.fieldName).toBe('incumbent');
      expect(error.expectedType).toBe('boolean');
      expect(error.actualType).toBe('string');
      expect(error.filePath).toContain('candidate-wrong-types.yml');
    }
  });

  it('throws FileNotFoundError for non-existent file', async () => {
    await expect(loadCandidate(join(VALID, 'candidate-nonexistent.yml'))).rejects.toThrow(
      FileNotFoundError,
    );
  });
});

describe('loadAllCandidates', () => {
  it('loads all candidate files from a directory', async () => {
    const candidates = await loadAllCandidates(join(VALID, 'candidates'));
    expect(candidates).toHaveLength(2);
    const slugs = candidates.map((c) => c.slug).sort();
    expect(slugs).toEqual(['petteri-orpo', 'sanna-marin']);
  });
});

// ─── Party loader ───────────────────────────────────────────────────

describe('loadParty', () => {
  it('loads a valid party with metadata', async () => {
    const party = await loadParty(join(VALID, 'party-sdp.yml'));

    expect(party.name).toBe('Suomen Sosialidemokraattinen Puolue');
    expect(party.abbreviation).toBe('SDP');
    expect(party.slug).toBe('sdp');
    expect(party.metadata).toEqual({
      founded: 1899,
      ideology: 'Social democracy',
      seats: 40,
    });
  });

  it('loads a minimal party (no metadata)', async () => {
    const party = await loadParty(join(VALID, 'party-kok.yml'));

    expect(party.name).toBe('Kansallinen Kokoomus');
    expect(party.abbreviation).toBe('KOK');
    expect(party.slug).toBe('kok');
    expect(party.metadata).toBeUndefined();
  });

  it('throws MissingFieldError when required field is missing', async () => {
    await expect(loadParty(join(INVALID, 'party-missing-name.yml'))).rejects.toThrow(
      MissingFieldError,
    );
  });

  it('reports the missing field name in the error', async () => {
    try {
      await loadParty(join(INVALID, 'party-missing-name.yml'));
      expect.fail('Expected MissingFieldError');
    } catch (err) {
      expect(err).toBeInstanceOf(MissingFieldError);
      const error = err as MissingFieldError;
      expect(error.fieldName).toBe('name');
    }
  });
});

describe('loadAllParties', () => {
  it('loads all party files from a directory', async () => {
    const parties = await loadAllParties(join(VALID, 'parties'));
    expect(parties).toHaveLength(2);
    const slugs = parties.map((p) => p.slug).sort();
    expect(slugs).toEqual(['kok', 'sdp']);
  });
});

// ─── Constituency loader ────────────────────────────────────────────

describe('loadConstituency', () => {
  it('loads a valid constituency', async () => {
    const constituency = await loadConstituency(join(VALID, 'constituency-pirkanmaa.yml'));

    expect(constituency.name).toBe('Pirkanmaan vaalipiiri');
    expect(constituency.slug).toBe('pirkanmaa');
    expect(constituency.region).toBe('Pirkanmaa');
  });

  it('throws InvalidFieldTypeError when name is not a string', async () => {
    await expect(loadConstituency(join(INVALID, 'constituency-wrong-type.yml'))).rejects.toThrow(
      InvalidFieldTypeError,
    );
  });

  it('reports type mismatch details in the error', async () => {
    try {
      await loadConstituency(join(INVALID, 'constituency-wrong-type.yml'));
      expect.fail('Expected InvalidFieldTypeError');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidFieldTypeError);
      const error = err as InvalidFieldTypeError;
      expect(error.fieldName).toBe('name');
      expect(error.expectedType).toBe('string');
      expect(error.actualType).toBe('number');
    }
  });
});

describe('loadAllConstituencies', () => {
  it('loads all constituency files from a directory', async () => {
    const constituencies = await loadAllConstituencies(join(VALID, 'constituencies'));
    expect(constituencies).toHaveLength(2);
    const slugs = constituencies.map((c) => c.slug).sort();
    expect(slugs).toEqual(['pirkanmaa', 'varsinais-suomi']);
  });
});

// ─── Roast loader ───────────────────────────────────────────────────

describe('loadRoast', () => {
  it('loads a valid roast with all fields including spiciness', async () => {
    const roast = await loadRoast(join(VALID, 'roast-sanna-marin.yml'));

    expect(roast.candidateSlug).toBe('sanna-marin');
    expect(roast.content).toContain('TikTok Prime Minister');
    expect(roast.generatedAt).toBe('2025-12-01T10:30:00Z');
    expect(roast.modelId).toBe('claude-sonnet-4-20250514');
    expect(roast.spiciness).toBe(8);
  });

  it('loads a valid roast without optional spiciness', async () => {
    const roast = await loadRoast(join(VALID, 'roast-petteri-orpo.yml'));

    expect(roast.candidateSlug).toBe('petteri-orpo');
    expect(roast.content).toContain('beige');
    expect(roast.generatedAt).toBe('2025-12-02T14:00:00Z');
    expect(roast.modelId).toBe('claude-sonnet-4-20250514');
    expect(roast.spiciness).toBeUndefined();
  });

  it('throws MissingFieldError when required field is missing', async () => {
    await expect(loadRoast(join(INVALID, 'roast-missing-content.yml'))).rejects.toThrow(
      MissingFieldError,
    );
  });

  it('reports the missing field name', async () => {
    try {
      await loadRoast(join(INVALID, 'roast-missing-content.yml'));
      expect.fail('Expected MissingFieldError');
    } catch (err) {
      expect(err).toBeInstanceOf(MissingFieldError);
      const error = err as MissingFieldError;
      expect(error.fieldName).toBe('content');
    }
  });
});

describe('loadAllRoasts', () => {
  it('loads all roast files from a directory', async () => {
    const roasts = await loadAllRoasts(join(VALID, 'roasts'));
    expect(roasts).toHaveLength(2);
    const slugs = roasts.map((r) => r.candidateSlug).sort();
    expect(slugs).toEqual(['petteri-orpo', 'sanna-marin']);
  });
});

// ─── Cross-reference validation ─────────────────────────────────────

describe('validateCrossReferences', () => {
  it('passes when all references are valid', async () => {
    const candidates = [
      {
        data: await loadCandidate(join(VALID, 'candidate-sanna-marin.yml')),
        filePath: join(VALID, 'candidate-sanna-marin.yml'),
      },
      {
        data: await loadCandidate(join(VALID, 'candidate-petteri-orpo.yml')),
        filePath: join(VALID, 'candidate-petteri-orpo.yml'),
      },
    ];
    const parties = [
      {
        data: await loadParty(join(VALID, 'party-sdp.yml')),
        filePath: join(VALID, 'party-sdp.yml'),
      },
      {
        data: await loadParty(join(VALID, 'party-kok.yml')),
        filePath: join(VALID, 'party-kok.yml'),
      },
    ];
    const constituencies = [
      {
        data: await loadConstituency(join(VALID, 'constituency-pirkanmaa.yml')),
        filePath: join(VALID, 'constituency-pirkanmaa.yml'),
      },
      {
        data: await loadConstituency(join(VALID, 'constituency-varsinais-suomi.yml')),
        filePath: join(VALID, 'constituency-varsinais-suomi.yml'),
      },
    ];
    const roasts = [
      {
        data: await loadRoast(join(VALID, 'roast-sanna-marin.yml')),
        filePath: join(VALID, 'roast-sanna-marin.yml'),
      },
      {
        data: await loadRoast(join(VALID, 'roast-petteri-orpo.yml')),
        filePath: join(VALID, 'roast-petteri-orpo.yml'),
      },
    ];

    // Should not throw
    expect(() =>
      validateCrossReferences({ candidates, parties, constituencies, roasts }),
    ).not.toThrow();
  });

  it('detects when a candidate references a non-existent party', async () => {
    const brokenCandidate = await loadCandidate(join(INVALID, 'candidate-broken-ref.yml'));

    const candidates = [
      { data: brokenCandidate, filePath: join(INVALID, 'candidate-broken-ref.yml') },
    ];
    const parties = [
      {
        data: await loadParty(join(VALID, 'party-sdp.yml')),
        filePath: join(VALID, 'party-sdp.yml'),
      },
    ];
    const constituencies = [
      {
        data: await loadConstituency(join(VALID, 'constituency-pirkanmaa.yml')),
        filePath: join(VALID, 'constituency-pirkanmaa.yml'),
      },
    ];
    const roasts: Array<{ data: Awaited<ReturnType<typeof loadRoast>>; filePath: string }> = [];

    try {
      validateCrossReferences({ candidates, parties, constituencies, roasts });
      expect.fail('Expected CrossReferenceError');
    } catch (err) {
      expect(err).toBeInstanceOf(CrossReferenceError);
      const error = err as CrossReferenceError;
      const partyIssue = error.issues.find((i) => i.field === 'partySlug');
      expect(partyIssue).toBeDefined();
      expect(partyIssue!.referencedSlug).toBe('nonexistent-party');
      expect(partyIssue!.targetType).toBe('party');
      expect(partyIssue!.message).toContain('nonexistent-party');
    }
  });

  it('detects when a candidate references a non-existent constituency', async () => {
    const brokenCandidate = await loadCandidate(join(INVALID, 'candidate-broken-ref.yml'));

    const candidates = [
      { data: brokenCandidate, filePath: join(INVALID, 'candidate-broken-ref.yml') },
    ];
    const parties = [
      {
        data: { name: 'Ghost Party', abbreviation: 'GP', slug: 'nonexistent-party' },
        filePath: 'ghost.yml',
      },
    ];
    const constituencies = [
      {
        data: await loadConstituency(join(VALID, 'constituency-pirkanmaa.yml')),
        filePath: join(VALID, 'constituency-pirkanmaa.yml'),
      },
    ];
    const roasts: Array<{ data: Awaited<ReturnType<typeof loadRoast>>; filePath: string }> = [];

    try {
      validateCrossReferences({ candidates, parties, constituencies, roasts });
      expect.fail('Expected CrossReferenceError');
    } catch (err) {
      expect(err).toBeInstanceOf(CrossReferenceError);
      const error = err as CrossReferenceError;
      const constituencyIssue = error.issues.find((i) => i.field === 'constituencySlug');
      expect(constituencyIssue).toBeDefined();
      expect(constituencyIssue!.referencedSlug).toBe('nonexistent-constituency');
      expect(constituencyIssue!.targetType).toBe('constituency');
      expect(constituencyIssue!.message).toContain('nonexistent-constituency');
    }
  });

  it('detects when a roast references a non-existent candidate', async () => {
    const brokenRoast = await loadRoast(join(INVALID, 'roast-broken-ref.yml'));

    const candidates: Array<{ data: Awaited<ReturnType<typeof loadCandidate>>; filePath: string }> =
      [];
    const parties: Array<{ data: Awaited<ReturnType<typeof loadParty>>; filePath: string }> = [];
    const constituencies: Array<{
      data: Awaited<ReturnType<typeof loadConstituency>>;
      filePath: string;
    }> = [];
    const roasts = [{ data: brokenRoast, filePath: join(INVALID, 'roast-broken-ref.yml') }];

    try {
      validateCrossReferences({ candidates, parties, constituencies, roasts });
      expect.fail('Expected CrossReferenceError');
    } catch (err) {
      expect(err).toBeInstanceOf(CrossReferenceError);
      const error = err as CrossReferenceError;
      const issue = error.issues.find((i) => i.field === 'candidateSlug');
      expect(issue).toBeDefined();
      expect(issue!.referencedSlug).toBe('nonexistent-candidate');
      expect(issue!.targetType).toBe('candidate');
      expect(issue!.message).toContain('nonexistent-candidate');
    }
  });

  it('collects multiple broken references in a single error', async () => {
    const brokenCandidate = await loadCandidate(join(INVALID, 'candidate-broken-ref.yml'));
    const brokenRoast = await loadRoast(join(INVALID, 'roast-broken-ref.yml'));

    const candidates = [
      { data: brokenCandidate, filePath: join(INVALID, 'candidate-broken-ref.yml') },
    ];
    const parties: Array<{ data: Awaited<ReturnType<typeof loadParty>>; filePath: string }> = [];
    const constituencies: Array<{
      data: Awaited<ReturnType<typeof loadConstituency>>;
      filePath: string;
    }> = [];
    const roasts = [{ data: brokenRoast, filePath: join(INVALID, 'roast-broken-ref.yml') }];

    try {
      validateCrossReferences({ candidates, parties, constituencies, roasts });
      expect.fail('Expected CrossReferenceError');
    } catch (err) {
      expect(err).toBeInstanceOf(CrossReferenceError);
      const error = err as CrossReferenceError;
      // Should have party ref, constituency ref, and roast ref issues
      expect(error.issues.length).toBeGreaterThanOrEqual(3);
    }
  });
});
