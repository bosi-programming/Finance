# Data schema & persistence spec

This document defines the JSON shape and persistence contract for the Finance FE v0 app.

## Source of truth

TypeScript interfaces are declared in `src/types/budget.ts`. The schemas below are the human-readable version of those types.

## Budget schema

```typescript
export type BudgetType = 'fixed' | 'percentage';

export interface Budget {
  id: string;
  name: string;
  type: BudgetType;
  value: number;
  category: string;
}
```

- `id`: stable identifier for the budget.
- `name`: user-facing label.
- `type`: `fixed` for absolute amounts, `percentage` for ratios of the remainder.
- `value`: amount in dollars when `type === "fixed"`; percentage in percent when `type === "percentage"`.
- `category`: user-defined grouping label.

## Salary schema

```typescript
export interface Salary {
  amount: number;
}
```

In the stored app state, salary is saved as a plain number:

```typescript
export interface AppState {
  version: 'v0';
  salary: number;
  budgets: Budget[];
}
```

- `amount`: non-negative salary value.
- `version`: app state schema version.

## Allocation result schema

```typescript
export interface BudgetAllocationItem extends Budget {
  amount: number;
}

export type CategoryTotals = Record<string, number>;

export interface AllocationResult {
  salary: number;
  fixedTotal: number;
  percentageTotal: number;
  remainder: number;
  remaining: number;
  allocations: BudgetAllocationItem[];
  categoryTotals: CategoryTotals;
  error: string | null;
  warning: string | null;
}
```

- `salary`: input salary.
- `fixedTotal`: sum of all fixed budget values.
- `percentageTotal`: sum of all computed percentage allocations.
- `remainder`: `salary - fixedTotal`.
- `remaining`: `remainder - percentageTotal`.
- `allocations`: each budget paired with its final allocated amount.
- `categoryTotals`: sum of allocated amounts per category.
- `error`: non-null when percentage budgets sum to more than 100%.
- `warning`: non-null when fixed budgets exceed salary.

## IndexedDB

- Database `finance-fe`, version 2, table `appState`, key `current`.
- Value: one row `{ version: "v0", salary: number | null, budgets: Budget[] }`. `salary` is `null` until the user sets one; the import and export file always has a number.
- No row means empty state. A row that fails validation also reads as empty and stays until the next write replaces it.
- Every store action writes the whole row. Two tabs: the last write wins.
- Version 2 adds two tables for the optional back-end, both with key `current`: `session` holds `{ token, email }` while logged in, and `sync` holds `{ localUpdatedAt, serverUpdatedAt }`.

## Back-end sync

- Sync moves the whole `AppState`, never single fields. The last write wins.
- While logged in, each store action sends the whole state with `PUT /app-state`. Nothing is sent while `salary` is `null`, since the API needs a number.
- On start and after login, `GET /app-state` loads the server copy. When its `updatedAt` is newer than the last local change, it replaces the local state; otherwise the local state is sent.
- "Newer" compares the server time with the browser clock at the last local change, so a device with a wrong clock can lose to an older write.
- A failed call keeps the local data. A refused token logs out on this browser only.
- The back-end checks a saved `AppState` with the same rules as an import. Its API is in the finance-be-ts `README.md`.

## JSON import/export format

The exported file is exactly the `AppState` object:

```json
{
  "version": "v0",
  "salary": 5000,
  "budgets": [
    {
      "id": "1",
      "name": "Rent",
      "type": "fixed",
      "value": 2000,
      "category": "Housing"
    },
    {
      "id": "2",
      "name": "Travel",
      "type": "percentage",
      "value": 60,
      "category": "Hobbies"
    },
    {
      "id": "3",
      "name": "Savings",
      "type": "percentage",
      "value": 30,
      "category": "Savings"
    }
  ]
}
```

Importing JSON replaces the current `AppState` in memory and in IndexedDB. The file is written to IndexedDB first; if that fails, nothing changes and the app shows "Import failed. Your data was not changed." The export file is named `finance-fe-v0.json`.

### Import validation

`src/persistence/schema.ts` checks every file with `zod`. A file with a `version` key must be an `AppState`; any other object must be a CLI export.

These files fail, with the same message, and change nothing:

- Invalid JSON, or a value that is not an object.
- Wrong types, missing fields or extra keys, at any level.
- A `version` other than `v0`.
- Negative or non-finite numbers.
- An empty `id`, `name` or `category`.
- Two budgets with the same `id`.
- A CLI export with no `salary`, including `{}`.

These files import, and the screens show their error or warning:

- Percentage budgets above 100%.
- Fixed budgets above the salary.

## CLI migration

The app accepts a JSON export from the existing CLI tool. The CLI groups are mapped to fixed or percentage budgets with user-defined categories:

| CLI group             | App type   | App default category |
| --------------------- | ---------- | -------------------- |
| `CONTAS_PESSOAIS`     | fixed      | `personal`           |
| `CONTAS_DA_EMPRESA`   | fixed      | `business`           |
| `ASSINATURAS`         | fixed      | `subscriptions`      |
| `INVESTIMENTOS_FIXOS` | fixed      | `fixed investments`  |
| `INVESTIMENTOS`       | percentage | `investments`        |
| `LAZER`               | percentage | `leisure`            |

Legacy export shape:

```typescript
export interface LegacyCliExport {
  salary?: number;
  fixed?: {
    personal?: number;
    business?: number;
    subscriptions?: number;
    fixedInvestments?: number;
  };
  percentage?: {
    investments?: number;
    leisure?: number;
  };
}
```

Each group value becomes one budget with a default category. The user can re-categorize after import, through budget CRUD.

- `id` is `legacy-<field>`, such as `legacy-fixedInvestments`.
- `name` equals the category.
- A group present as `0` stays a budget. An absent group adds none.
- `salary` is optional in the type but required on import.

## Remaining

- `remaining` is always part of `AllocationResult`.
- The UI shows the value as `Remaining` in every state that shows the breakdown, including `$0` and negative values such as `-$500`.

## Sample files

- `samples/app-state-valid.json`
- `samples/app-state-warning.json`
- `samples/app-state-error.json`
- `samples/legacy-cli-export.json`

## Related docs

- `budget-domain-model.md` — allocation rules.
- `user-journey.md` — routes, flows, and import/export behavior.
- `v0.md` — v0 scope, persistence, and architecture.
