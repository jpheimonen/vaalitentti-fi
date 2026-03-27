# Research

## Related Code

This is a greenfield project. The repository contains no application code, configuration files, dependencies, or existing infrastructure.

**Existing files:**
- `.gitignore` — Empty gitignore file, will need to be populated with Node.js/TypeScript ignores for the monorepo
- `tasks/0001-vaalitentti-mvp/requirements.md` — The requirements specification for this task
- `tasks/0001-vaalitentti-mvp/_history.md` — Pipeline history log

**Git state:**
- Repository has a `main` branch and a `feature/init-vibing` branch
- Remote origin is configured (GitHub)
- Minimal commit history (initial commit with empty gitignore)

## Reuse Opportunities

None. There is no existing code to reuse or extend. Everything will be built from scratch.

## Patterns and Conventions

No established patterns exist in this codebase yet. The following observations from the repository and requirements inform what conventions should be established:

- **Monorepo structure**: The task directory convention (`tasks/NNNN-name/`) already exists and should be preserved at the repo root alongside the Turborepo `packages/` directory.
- **Branch naming**: The existing branch `feature/init-vibing` suggests a `feature/` prefix convention for feature branches.
- **Language**: The requirements specify TypeScript throughout (frontend and backend), so all packages should share consistent TypeScript configuration.
- **Content format**: Requirements specify YAML for static content files (roasts, candidate data, party data), which is a deliberate choice over JSON or markdown for human readability with structure.

## Risks and Concerns

- **Truly empty repo**: There are zero dependencies, zero config files, and zero boilerplate. The first implementation step will need to scaffold the entire Turborepo monorepo, all package.json files, TypeScript configs, linting, formatting, and toolchain from scratch. This is a significant amount of foundational work before any feature code can be written.
- **Gitignore is empty**: The `.gitignore` needs to be populated before any `node_modules`, build artifacts, `.env` files, or other generated content is created, to avoid accidentally committing them.
- **No CI/CD configuration**: GitHub Actions workflows will need to be created from scratch. The requirements specify webhook-triggered rebuilds, which require both the workflow definitions and the backend webhook implementation to be coordinated.
- **No existing design system or component library**: The brutalist/punk aesthetic will be built entirely from scratch with Tailwind CSS. There are no existing design tokens, components, or style conventions to build on.
- **Multiple deployment targets in one monorepo**: The static site (CDN-deployed) and the dynamic portal (server-deployed) have fundamentally different build and deployment pipelines that both need to work within the Turborepo setup. This adds complexity to the CI/CD configuration.
- **SSE streaming with Hono**: Hono's SSE support and its integration with Vercel AI SDK need to work together correctly. This is a less common combination than, say, Next.js API routes with Vercel AI SDK, so there may be less community documentation to reference.
- **YAML content pipeline**: Using YAML files as the content source for Next.js static builds requires a custom content loading layer during the build process. This isn't a standard Next.js pattern and will need to be implemented carefully to work with static export.
- **Stub auth abstraction**: Building a fake auth system that is simultaneously easy to use for local development AND cleanly abstracted enough to swap in real providers later requires careful interface design upfront. Getting this wrong could mean a rewrite when real auth is added.
