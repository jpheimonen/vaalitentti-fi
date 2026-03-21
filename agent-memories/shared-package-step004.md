# Step 004 — AI Personality Config & i18n

## AI Personality Config

- Type definition: `packages/shared/src/types/personality.ts` (AIPersonalityConfig, ToneParameters, GrillingRule, Guardrail)
- Default config YAML: `packages/shared/config/default-personality.yml`
- Loader: `packages/shared/src/loaders/personality-loader.ts`
  - `loadPersonalityConfig(filePath)` — reads+validates YAML
  - `resolvePersonalityConfig(overridePath?)` — checks override path, env var `VAALITENTTI_PERSONALITY_CONFIG`, falls back to default
  - `DEFAULT_PERSONALITY_CONFIG_PATH` — resolved path to the default config
- Required prompt placeholders: `{{candidateName}}`, `{{vaalikoneAnswers}}`, `{{candidateMetadata}}`
- Uses the same validation utilities (`requireString`, `requireArray`, etc.) from `validation.ts`

## i18n System

- Core module: `packages/shared/src/i18n/`
  - `i18n.ts` — `t()` lookup, `registerLocale()`, `clearLocales()`, `getRegisteredLocales()`, `getLocale()`
  - `types.ts` — TranslationStrings, InterpolationValues, LocaleRegistration
  - `locales/en.ts` — all English strings
  - `setup.ts` — auto-registers English on import via `initI18n()`
- Dot-notation key access: `t('common.nav.home')`
- Interpolation: `t('key', 'en', { count: 42 })` replaces `{{count}}`
- Fallback chain: requested locale → English → `[missing: key]`
- Adding a new locale: call `registerLocale()` with code, name, and strings

## Testing

- Personality tests: `src/loaders/personality-loader.test.ts` (17 tests)
- i18n tests: `src/i18n/i18n.test.ts` (29 tests)
- Test fixtures in `src/loaders/__fixtures__/{valid,invalid}/personality-*.yml`

## Running tests

- From shared package dir: `npx vitest run`
- All 85 tests pass (including pre-existing loader and constant tests)
