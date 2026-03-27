# Step 005 — Content Package Mock Data & Validation

## Content Data Structure

All YAML content lives in `packages/content/data/`:

- `candidates/` — 28 candidate YAML files (slug-named, e.g. `matti-virtanen.yml`)
- `constituencies/` — 13 Finnish parliamentary election constituencies
- `parties/` — 8 parties (sdp, kok, ps, kesk, vihr, vas, rkp, kd)
- `roasts/` — 14 candidate roasts (named by candidate slug)
- `party-roasts/` — 2 party roasts (kok.yml, sdp.yml)

## Candidate Metadata Variety

- 9 incumbents with full metadata (6/6 fields: socialLinks, politicalHistory, committeeMemberships, votingRecord, campaignWebsite, photoUrl)
- ~10 non-incumbents with minimal metadata (0/6 optional fields)
- Several with partial metadata (1-4 optional fields)
- All candidates have 12 vaalikone answers with varying numbers of justifications

## Roast Requirements

- Each roast must be 200+ words
- Must reference at least one specific vaalikone topic
- 3 roasts have spiciness scores (matti-virtanen: 9, maria-nieminen: 8, anna-korhonen: 7)
- All include generatedAt (ISO 8601) and modelId fields

## Validation Script

- Location: `packages/content/src/validate.ts`
- Run: `npx tsx packages/content/src/validate.ts` or `npx turbo run validate --filter=@vaalitentti/content`
- Uses shared package loaders: loadCandidate, loadParty, loadConstituency, loadRoast, loadPartyRoast
- Cross-reference validation via validateCrossReferences
- Exits 0 on success, 1 on failure with clear error messages

## Turbo Task

- `validate` task defined in `turbo.json` with `dependsOn: ["^build"]`
- `validate` script in content `package.json`: `tsx src/validate.ts`
