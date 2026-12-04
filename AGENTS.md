- **Stack:** React 19, TypeScript 5.9, Vite 7, TailwindCSS 4.
- **Design System:** `bosi-design-system`.
- **Testing:** Vitest, React Testing Library, Playwright.

## Project

- Local-first budget-based finance app. It works alone in the browser; an optional back-end (`../finance-be-ts`) adds an account, sync across devices and MCP access when the build sets `VITE_API_URL`.
- User creates budgets with fixed dollar amounts or percentages.
- Salary input -> subtract fixed budgets -> distribute remaining across percentage budgets.
- If percentage budgets sum to >100 -> show error.
- If fixed budgets exceed salary -> show warning.
- Any unallocated amount after percentage distribution -> show as **Remaining**.
- Persistence: IndexedDB (Dexie) + JSON import/export. With the back-end, a logged-in person's whole `AppState` also syncs; last write wins.
- v0 design starts from scratch; multiple routes.

## Git

- Personal project: commit directly to `main`. Do not create branches or open PRs.

## v0 Architecture Decisions

- **Routing:** TanStack Router.
- **State:** Zustand.
