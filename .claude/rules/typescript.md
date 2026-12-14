---
paths:
  - "**/*.ts"
  - "**/*.tsx"
---
# TypeScript

Adapted from ECC's typescript rules; trimmed to match this repo. `CLAUDE.md` wins on conflict.

- Type exported functions and component props. Infer obvious locals.
- `unknown` plus narrowing for external input. Avoid `any`.
- Validate every trust boundary (API route bodies, imported files, env) with zod; infer types from the schema (`z.infer`).
- String-literal unions over `enum`. `interface` for extendable object shapes, `type` for unions.
- Do not mutate props, store state or document slices; return new objects (spread).
- Narrow caught errors with `error instanceof Error`. Do not swallow errors: rethrow or surface them.
- Secrets come from env and throw at startup when missing. Never hardcode.
- Log with the project's `pino` logger, not `console.log`.
- Do not use `React.FC`.
