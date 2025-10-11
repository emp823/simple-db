# Repository Guidelines

## Project Structure & Module Organization
The TypeScript source lives in `src/`. `database.ts` exposes the `SimpleDB` implementation, while `transaction-log.ts` handles the write-ahead log used for persistence. `index.ts` re-exports the public API and should stay lightweight. Developer-facing examples belong in `example.ts`. Jest specifications sit under `src/__tests__` and mirror the module names (e.g., `database.test.ts`). Bundled JavaScript artifacts are generated in `dist/`; never edit them directly. Root-level configuration files (`tsconfig.json`, `jest.config.js`, `.eslintrc`) are single sources of truth for tooling.

## Build, Test, and Development Commands
- `npm run build`: compile the TypeScript sources to `dist/` using `tsc`.
- `npm run dev`: execute `src/example.ts` via `ts-node` for a quick manual smoke test.
- `npm test` / `npm run test:watch`: run the Jest suite once or in watch mode.
- `npm run lint` and `npm run lint:fix`: check or auto-fix ESLint issues.
- `npm run format:check` and `npm run format`: verify or apply Prettier formatting before review.
- `npm run clean`: remove `dist/` to guarantee a fresh build.

## Coding Style & Naming Conventions
Follow the existing Prettier formatting (two spaces, trailing semicolons) and keep files ASCII. Classes use `PascalCase`, variables and functions use `camelCase`, and exported constants use `UPPER_SNAKE_CASE`. Prefer explicit TypeScript types and interfaces that align with the strict compiler options in `tsconfig.json`. Update `index.ts` whenever you add a new public surface so consumers gain access from a single entry point.

## Testing Guidelines
Author tests with Jest and `ts-jest`. Place new specs beside their subject in `src/__tests__`, naming them `<module>.test.ts`. Aim to preserve the current near-100% coverage; add regression-focused cases whenever bugs are fixed. Run `npm test` locally, and include `npm test -- --coverage` when validating significant features. Favor exercising the database API over mocks so schema validation and indexing logic stay exercised.

## Commit & Pull Request Guidelines
Keep commits small, focused, and in the imperative mood (history examples: “Write ahead log”, “Improve primary keys”). Reference related issues in the body when helpful. Each PR should summarize behavior changes, note any schema or persistence implications, and list the commands you ran (`npm test`, `npm run lint`). If behavior differs from the README examples, update documentation or provide new samples.
