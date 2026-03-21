# Monorepo Structure & Commands

## Package Layout

- `packages/shared` - Domain types and utilities (@vaalitentti/shared), built with `tsc --build`
- `packages/content` - YAML data files (@vaalitentti/content), built with `tsc --build`. Data dirs: `data/{candidates,parties,constituencies,roasts}`
- `packages/frontend` - Next.js static site (@vaalitentti/frontend), static export (`output: 'export'`), output dir: `out/`. Uses Tailwind CSS v4 with `@tailwindcss/postcss`.
- `packages/portal` - Vite React SPA (@vaalitentti/portal), output dir: `dist/`. Uses Tailwind CSS v4 with `@tailwindcss/vite`.
- `packages/backend` - Hono server (@vaalitentti/backend), built with `tsc --build`, run with `tsx`. Health check: `GET /health`

## Dependency Graph

- shared: no internal deps (built first)
- content: no internal deps (built first)
- frontend: depends on shared, content
- portal: depends on shared
- backend: depends on shared, content

## Key Commands (from root)

- `npm run build` - builds all packages via Turborepo
- `npm run lint` - ESLint all packages
- `npm run format` - Prettier check
- `npm run typecheck` - tsc --noEmit all packages
- `npm run test` - vitest run in all packages
- `npm run test:e2e` - Playwright tests

## Config Notes

- TypeScript: `tsconfig.base.json` at root, packages extend it
- ESLint: `.eslintrc.json` at root (ESLint v8 flat-compat)
- Prettier: `.prettierrc` with `tasks/` in `.prettierignore`
- Vitest: all packages have `passWithNoTests: true`
- Turbo: `turbo.json` with `^build` dependency for lint/typecheck/test
- Node.js v24, npm v11
- Frontend vitest uses jsdom + @vitejs/plugin-react
- Portal vitest uses jsdom + @vitejs/plugin-react
