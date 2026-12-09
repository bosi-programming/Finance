# End-to-end tests

`e2e/user-flow.spec.ts` drives one user journey in real Chromium against the production build.

- Vitest tests use jsdom and split by screen.
- This test catches breakage between screens, with a real file download and file chooser.

## Coverage

One test, `user flow from salary to JSON round trip`, starting from empty IndexedDB:

| Step                    | Checks                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `enter salary`          | `5000` and `Continue` land on `/budgets`                                                  |
| `add fixed budget`      | Rent, category Housing, `Fixed · $2,000 / month`                                          |
| `add percentage budget` | Travel, category Hobbies, `Percentage · 60%`                                              |
| `view result`           | Salary `$5,000`, Rent `$2,000`, Travel `$1,800`, Remaining `$1,200`                       |
| `export JSON`           | Downloads `finance-fe-v0.json` with version `v0`, salary and both budgets                 |
| `import JSON`           | New browser context imports that file through `Import JSON`; `/result` shows same numbers |

`e2e/route-guards.spec.ts` holds one test, `redirects a fresh /result and keeps /result on reload`, starting from empty IndexedDB:

- a fresh `/result` lands on `/salary`;
- after saving salary `5000` and adding budget Rent, `/result` stays on `/result` across a real browser reload.

`e2e/backend-sync.spec.ts` holds one test, `a budget written by one browser appears in the other after reload`. It runs only with `E2E_API_URL` set (see Backend sync against the Nest API):

- browser contexts A and B log in to one account through the real `POST /auth/login`, sent from the page;
- A saves salary `5000` and adds a budget named `Synced <uuid>`, and its `PUT /app-state` answers 2xx;
- after A's salary `PUT`, B loads the salary and shows no such budget on `/budgets`; after A saves the budget, B shows it on `/budgets` after a reload whose `GET /app-state` answers 2xx.

`e2e/read-api-account.spec.ts` checks `readApiAccount` with no browser: no account without `E2E_API_URL`, an error naming `E2E_API_EMAIL` and `E2E_API_PASSWORD` when either is missing, and the API URL without spaces or trailing slashes.

Not covered here:

- Error and warning states, validation, edit and delete: see `src/pages/Budgets.test.tsx` and `src/pages/Result.test.tsx`.
- Other redirect rules, nav link redirects and history: see `src/router.test.tsx` and `src/domain/routing/routeRedirect.test.ts`.
- Other browsers and mobile viewports: Chromium with Desktop Chrome viewport only.

## Run

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```

- Install the browser once per machine.
- `pnpm test:run` does not run this test: Vitest includes `src/**` only.
- Without `CI` or `E2E_API_URL` set, a server already on port 4173 is reused, so stop old previews to test a fresh build.
- Failure traces land in `test-results/`, which git ignores.

## How it works

- `playwright.config.ts` runs `pnpm build`, then `vite preview` on port 4173.
- `baseURL` must stay on `localhost`: `crypto.randomUUID` in `Budgets.tsx` needs a secure context.
- `user-flow.spec.ts` uses user-visible roles and labels only, with no store, IndexedDB or `src` import.
- `retries` is `0`, so flakes show instead of hiding.
- Each store action writes IndexedDB without waiting. A `page.goto` or `page.reload` right after an edit can cancel that write, so `route-guards.spec.ts` polls the stored row first. It only reads the row; it never writes it.
- One long test means a failure hides later steps; step titles name the failure.
- If a failure exposes an app bug, fix it test-first in a unit or page test. Do not loosen this test.

## CI

GitHub Actions runs this test in `.github/workflows/e2e.yml`, workflow `E2E`.

- Triggers: push to `main` and manual `workflow_dispatch`.
- Runs on Ubuntu with Node 22 and pnpm from `packageManager` in `package.json`.
- Installs Chromium with the Playwright version the lockfile pins, then runs `pnpm test:e2e`.
- On failure, uploads `test-results/` as artifact `playwright-test-results`, kept 7 days.
- First green run: [41487130102](https://github.com/bosi-programming/Finance/actions/runs/41487130102), commit `491122b`.

## Backend sync against the Nest API

`backend-sync.spec.ts` checks the front against a real Nest API from `../finance-be-ts`. Without `E2E_API_URL` the spec is skipped, so `pnpm test:e2e` and the `E2E` workflow run as before.

Start Postgres, Mailpit and the API on a Podman network. From `../finance-be-ts`:

```sh
podman build -f Containerfile -t finance-be-ts:local .
podman network create finance-net
podman run -d --name finance-pg --network finance-net -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=finance postgres:17-alpine
podman run -d --name finance-mail --network finance-net -p 8025:8025 axllent/mailpit
until podman exec finance-pg pg_isready -U postgres -d finance; do sleep 1; done
podman run -d --name finance-be-ts --network finance-net -p 3000:3000 \
  -e DATABASE_URL=postgresql://postgres:postgres@finance-pg:5432/finance \
  -e PUBLIC_URL=http://localhost:3000 \
  -e CORS_ORIGIN=http://localhost:4173 \
  -e SMTP_HOST=finance-mail -e SMTP_PORT=1025 -e SMTP_SECURITY=none \
  -e SMTP_FROM=finance@localhost \
  finance-be-ts:local
curl http://localhost:3000/health
```

These are the commands from the `finance-be-ts` README, section Container image, with two changes: `CORS_ORIGIN` is `http://localhost:4173`, the port Playwright serves the front on, and Mailpit publishes port 8025. The README's `CORS_ORIGIN=http://localhost:5173` fits `pnpm dev`; with it, the browser blocks the login and the test fails. The API takes one origin, so one API run serves either `pnpm dev` or this test.

Create a throwaway account; the test writes budgets to it, so never use a real one:

```sh
curl -i -X POST http://localhost:3000/auth/sign-up -H 'Content-Type: application/json' \
  -d '{"email":"e2e@example.test","password":"<password>"}'
```

Open the email at http://localhost:8025 and follow its link to confirm the account. Then run the spec:

```sh
E2E_API_URL=http://localhost:3000 E2E_API_EMAIL=e2e@example.test \
  E2E_API_PASSWORD='<password>' pnpm test:e2e backend-sync.spec.ts
```

| Variable           | Meaning                                     |
| ------------------ | ------------------------------------------- |
| `E2E_API_URL`      | Base URL of the Nest API; turns the spec on |
| `E2E_API_EMAIL`    | Email of the confirmed test account         |
| `E2E_API_PASSWORD` | Password of that account                    |

- With `E2E_API_URL` set and `E2E_API_EMAIL` or `E2E_API_PASSWORD` missing, the test fails and names both; it does not skip.
- If the API is down or answers without CORS headers for `http://localhost:4173`, the test fails.
- `playwright.config.ts` passes `E2E_API_URL` to the build as `VITE_API_URL`, which Vite reads at build time. So with `E2E_API_URL` set, Playwright builds fresh and never reuses a server on port 4173; stop any `pnpm preview` first.
- No Settings screen is mounted yet, so the test logs in with `fetch` from the page and writes the session to IndexedDB, as the login form would.
- Traces are off for this spec, so no token or password lands in `test-results/`.
- Each run names its budget with a fresh UUID, so runs can repeat on one account.
- CI never sets `E2E_API_URL`, so CI skips this spec.
