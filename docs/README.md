# Docs

| File                     | Purpose                                                           |
| ------------------------ | ----------------------------------------------------------------- |
| `budget-domain-model.md` | Fixed/percentage budget rules and allocation pipeline             |
| `user-journey.md`        | End-to-end flows, redirect rules, and import/export behavior      |
| `v0.md`                  | v0 scope, non-goals, persistence, architecture, and CLI migration |
| `data-schema.md`         | JSON schemas, IndexedDB row, import/export format, CLI mapping    |
| `../samples/`            | Sample JSON files for app states and legacy CLI migration         |
| `../src/types/budget.ts` | TypeScript source of truth for all data schemas                   |
| `design-system.md`       | Tokens, components, and usage patterns for the UI                 |
| `e2e-testing.md`         | Playwright user flow, how to run it, and CI status                |
| `ci.md`                  | GitHub Actions workflows and the pre-commit hook                  |
| `i18n.md`                | Languages, number and currency formats, adding translated text    |

The optional back-end lives in [finance-be-ts](https://github.com/bosi-programming/finance-be-ts); `v0.md` and `data-schema.md` describe how the front uses it.
