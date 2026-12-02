# Expansion Cycle 3 — Shared Engineering Brief

This brief is the contract for every module completed in the 2026-12-01 mass
expansion cycle. Read it fully before writing code. Read the reference modules
first — they are the source of truth for house style, validation, auditing and
event emission.

## Stack

* Backend: NestJS 11 + TypeORM 0.3 + class-validator, `backend/`, TypeScript
  with `strict: false`, `strictNullChecks: false`, `noImplicitAny: false`.
* Frontend: Next.js 15 App Router, React 19, Tailwind CSS v4, client components,
  `frontend/src`, TypeScript with `strict: true`.
* Node 24, npm 11. Never run `npm install` — every dependency you need exists.

## Reference implementations (read these first)

| Concern | File |
| --- | --- |
| Module / controller / service / spec structure | `backend/src/sourcing/*` |
| Lifecycle + CAPA state machine | `backend/src/quality/quality.service.ts` |
| Entity column + check constraints | `backend/src/sourcing/entities/sourcing-rfx.entity.ts` |
| Input validation helpers | `backend/src/utils/validation.util.ts` |
| Audit trail | `backend/src/audit/audit.service.ts` |
| Domain event emission | `backend/src/webhooks/webhooks.service.ts` (`dispatchEvent`) |
| Non-blocking optional integration | `backend/src/quality/quality.service.ts` (`@Optional() service`) |
| Workspace page UX | `frontend/src/app/workspace/quality/page.tsx` |

## Backend rules (non-negotiable)

1. **Organisation isolation.** Every repository read and write carries
   `organization_id`. Listings use a query builder with
   `where('x.organization_id = :orgId', { orgId })`. Never allow a caller to
   supply `organization_id`; it always comes from `req.user.organization_id`.
2. **Validation.** Every controller body goes through
   `requireFields(...)` / `requireString(...)` / `requireNumber(...)` /
   `requireEnum(...)` / `optionalUuid(...)` / `optionalDate(...)` before any
   `repo.create(...)`. Inline object types never reach the global
   `ValidationPipe`.
3. **Money and quantities.** Keep a module-local `round2` helper. Store
   `numeric`-style values as JS numbers rounded to two decimals; never let
   floating point drift reach the API response.
4. **Document numbers.** `<PREFIX>-<YYYYMMDD>-<4 digit sequence>` generated
   server-side, unique per organisation (DB unique index), and never accepted
   from request bodies.
5. **Status machines.** Explicit transition maps exactly like
   `NCR_TRANSITIONS` in the quality module. Invalid transitions throw
   `ConflictException`; closed/terminal states are not reopened.
6. **Transactions.** Multi-table writes use `this.dataSource.transaction()`
   with a `QueryRunner`-scoped manager. Never half-commit a document.
7. **Audit.** Every create/transition/delete writes an audit event through
   `AuditService.log({ organization_id, actor_user_id, action, resource_type,
   resource_id, metadata })`. `resource_id` is required.
8. **Events.** After a successful commit call
   `this.webhooks?.dispatchEvent(orgId, '<topic>', {...})` — never inline,
   never before the commit, never throw on failure.
9. **Optional dependencies.** Cross-module services are injected with
   `@Optional() private readonly x?: XService` and guarded with `if (this.x)`.
   Only TypeORM entities from other modules are imported for
   `TypeOrmModule.forFeature([...])`.
10. **Controllers.** `@Controller('api/v1/private/<module>')` with
    `@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)`, `READ_ROLES` /
    `WRITE_ROLES` constant arrays copied from the sourcing controller, and
    `ParseUUIDPipe` on every `:id` parameter.
11. **SQLite dev parity.** Entities must work under `better-sqlite3`
    synchronize. Avoid Postgres-only column types (`text[]`); use
    `type: 'simple-json'` for objects/arrays and plain columns for numbers.
12. **`Role`** is `UserRole` re-exported from `../auth/dto/login.dto`. Valid
    values are listed in `backend/src/types/index.ts`. `Role.FINANCE_ADMIN`
    does not exist.
13. **DTO types used inside decorated signatures** must be imported with
    `import type { ... }` (project uses `isolatedModules` +
    `emitDecoratorMetadata`).
14. **`DataSource`** is imported from `typeorm`, never from `@nestjs/typeorm`.

## Migration rules

One new file per module:
`backend/src/migrations/<timestamp>-PascalCaseName.ts` with
`export class <Name><Timestamp> implements MigrationInterface`.

```ts
async up(runner: QueryRunner): Promise<void> {
  if (runner.connection.options.type !== 'postgres') return;
  await runner.query(`CREATE TABLE IF NOT EXISTS ...`);
  await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS ...`);
}
```

* `id uuid PRIMARY KEY DEFAULT uuid_generate_v4()`
* `organization_id varchar NOT NULL`
* `NOT NULL DEFAULT` on every enumerated or defaulted column
* `CONSTRAINT "CHK_..." CHECK (status IN (...))` mirroring the entity
* foreign keys `REFERENCES <table>(id) ON DELETE CASCADE` where the child is
  meaningless alone
* `down()` drops child tables first, then parents, wrapped in the same
  postgres guard.

Migrations for this cycle already exist for the tables below; an agent may
edit **only** the migration file that belongs to their own module.

## Test rules (`*.service.spec.ts`)

* Mock repositories with `jest.fn()` like `quality.service.spec.ts`
  (`find`, `findOne`, `save`, `create`, `createQueryBuilder`).
* At least 3 tests: happy path, a validation rejection, and a state-machine or
  invariant rejection.
* Run `npx jest src/<module> --silent` and make them pass.

## Frontend rules (`frontend/src/app/workspace/<route>/page.tsx`)

* `'use client';` at the top.
* Import API helpers from `@/lib/api` (`apiGet`, `apiPost`, `apiPatch`,
  `apiDelete`, `apiErrorMessage`) and CSV export from `@/lib/export-csv`.
* Use the existing UI kit: `Card`, `Button`, `Badge`, `Modal`, `Input`,
  `Select`, `Textarea`, `EmptyState`, `Skeleton` from `@/components/ui/*`.
* `toast` from `sonner` for feedback, all API calls wrapped in try/catch that
  surfaces `apiErrorMessage(error, 'fallback')`.
* One page per module with tab navigation for each register, a summary strip,
  filters, a create modal, an edit/action modal, and an empty state.
* Strict TypeScript: no `any` leaks into props you define, no unused imports.
* Never edit `frontend/src/lib/*`, `frontend/src/components/*`, or other pages.

## Files you must NOT create or modify

* `backend/src/app.module.ts`, `backend/src/main.ts`, `backend/package.json`
* `frontend/src/components/sidebar.tsx`, `frontend/src/lib/*`
* Any file under another module directory
* Any migration other than your own module's file

The integrator wires module registration and sidebar navigation centrally.

## Definition of done

1. Entities, service, controller, module, spec, migration exist and are
   internally consistent.
2. `cd backend && npx tsc -p tsconfig.build.json --noEmit 2>&1 | findstr <module>`
   reports **no errors in files you own** (other agents are editing in
   parallel; ignore errors in files you do not own).
3. `cd backend && npx jest src/<module>` passes.
4. Frontend page renders every register from the module with real data binding,
   loading and error states, and action buttons wired to the real endpoints.
5. No placeholder, TODO, stub, `throw new Error('not implemented')`, or dead
   button anywhere in the deliverables.