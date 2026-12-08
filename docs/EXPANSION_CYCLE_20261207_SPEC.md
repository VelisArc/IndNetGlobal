# Expansion Cycle 2026-12-07 — Shared Implementation Spec

This document defines the exact conventions for the new expansion cycle. Every agent/module MUST follow it so all new code compiles and integrates cleanly.

## Reference implementation (read these first)
- Module: `backend/src/blockchain-smart-contract-audit/blockchain-smart-contract-audit.module.ts`
- Entity: `backend/src/blockchain-smart-contract-audit/entities/smart-contract-audit.entity.ts`
- DTO: `backend/src/blockchain-smart-contract-audit/dto/index.ts`
- Service: `backend/src/blockchain-smart-contract-audit/services/smart-contract-audit.service.ts`
- Controller: `backend/src/blockchain-smart-contract-audit/controllers/smart-contract-audit.controller.ts`
- Frontend page: `frontend/src/app/workspace/warehouse-automation/page.tsx`
- Frontend API client: `frontend/src/lib/new-modules-api.ts`

## Backend conventions (strict)
- Work ONLY inside `backend/src/<module-slug>/`. Do NOT edit `app.module.ts`, `tsconfig*.json`, or any shared file. The orchestrator wires those.
- Folder layout: `<module-slug>/<module-slug>.module.ts`, `entities/*.entity.ts` + `entities/index.ts`, `dto/index.ts`, `services/<name>.service.ts`, `controllers/<name>.controller.ts`.
- Entities: `@Entity('unique_snake_case_table')`, `@PrimaryGeneratedColumn('uuid')`, `organizationId` column `uuid` + `@ManyToOne(() => Organization) @JoinColumn({ name: 'organizationId' })` importing from `../../iam/entities/organization.entity`, `createdById` similarly with `User` from `../../iam/entities/user.entity`. Add `@Index()` on organizationId, status/type, createdAt and composite `@Index(['organizationId', '<field>'])`. Use `@Column({ type: 'jsonb', nullable: true })` for JSON fields, `@Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })` for money, `@CreateDateColumn()`, `@UpdateDateColumn()`. Use TS enums with lowercase string values declared in the entity file and re-exported from `entities/index.ts`.
- Use soft-delete/archive pattern via an `archived: boolean` column (default false), NOT hard delete for list entities. Expose archive endpoints.
- DTOs: `class-validator` decorators (`@IsString`, `@IsOptional`, `@IsEnum`, `@IsUUID`, `@IsInt`, `@Min`, `@Max`, `@IsObject`, `@IsArray`, `@IsBoolean`, `@Type(() => Number)` from `class-transformer`). Provide Create/Update/List DTOs per entity plus response/stat DTOs as plain classes.
- Service: `@Injectable()`, inject repositories with `@InjectRepository(Entity)`, all reads scoped by `organizationId`, throw `NotFoundException`/`BadRequestException`. Implement REAL computation logic (no fake placeholder values), including stats, scoring, status transitions, and deterministic simulators where applicable. Use `createQueryBuilder` with `skip`/`take` and `getManyAndCount()` for lists, returning `{ data, total }`. Emit domain events optionally via `EventEmitter2` (optional; skip if not needed).
- Controller: `@ApiTags`, `@ApiBearerAuth()`, `@Controller('api/v1/private/<module-slug>')`, `@UseGuards(AuthGuard, PermissionsGuard)` importing `AuthGuard` from `../../guards/auth.guard`, `PermissionsGuard` from `../../guards/permissions.guard`, `RequirePermissions` from `../../guards/permissions.decorator`, `CurrentUser` from `../../auth/decorators/current-user.decorator`, `User` from `../../iam/entities/user.entity`. Use `@RequirePermissions('<resource>:read|write|delete|approve')` on every endpoint, `@Param('id', ParseUUIDPipe)`, `@CurrentUser() user: User` and `user.organization_id`. Swagger `@ApiOperation`/`@ApiResponse`. Aim for 14–20 endpoints per module.
- Module: `@Module({ imports: [TypeOrmModule.forFeature([...all entities, Organization, User]), AuditModule], controllers: [...], providers: [...], exports: [Service, TypeOrmModule] })`; import `AuditModule` from `../audit/audit.module`. Keep it simple; do NOT use `ScheduleModule.forRoot()` (already global elsewhere). Export class named `<Pascal>Module` exactly as specified per module.
- Keep `strict: false`, `noImplicitAny: false` but still write clean, typed code. No unused imports that could break lint. No `any` where a typed record would be clearer.
- `npm run build` runs from `backend/`; the orchestrator will run it after integration and fix any errors.

## Frontend conventions (strict)
- Work ONLY inside `frontend/src/app/workspace/<module-slug>/page.tsx` and `frontend/src/lib/<module-slug>-api.ts`. Do NOT edit shared files.
- API client file: `import { api } from './api';` and export `<camelName>Api` object with typed interfaces; endpoints use `/private/<module-slug>/...` (base already contains `/api/v1`). Include list/create/get/update/archive plus all action endpoints and a `getSummary()`.
- Page: `"use client"` at top, React hooks, icons from `@/components/icons/lucide-fallback`, UI from `@/components/ui/*` (card, badge, input, button, pagination, skeleton, empty-state, dialog, form), `sonner` toast, `zod` + `react-hook-form` for create dialog. Real functional flows: load list + summary, filters, pagination, create dialog, action buttons (with `window.prompt`/`window.confirm` where a quick input is acceptable), error toasts, loading skeletons, empty state. Use `any` typed entities consistent with existing pages.
- Keep pages self-contained and compile-safe with the project's existing TS config.

## RBAC wiring (added after the first pass — required for every new module)

A module is not complete until its permission namespace is grantable.

- **Permission catalogue** — add one key per action to `MODULE_PERMISSIONS` in
  `backend/src/constants/permissions.constants.ts`, using the platform's
  `<resource>:<action>` format (`third_party_risk:read`, not `third_party_risk.read`).
  Actions: `read`, `write`, `delete` and, where the module has an approval
  step, `approve`.
- **Role templates** — add a `ROLE_PERMISSIONS.<role_name> = [...]` block. Every
  permission listed must exist in `MODULE_PERMISSIONS`; `owner`/`super_admin`
  inherit the whole catalogue automatically via `Object.values(...)`.
- **Assignable roles** — a role that is not listed in
  `IamService.ASSIGNABLE_ROLES` (`backend/src/iam/iam.service.ts`) cannot be
  assigned to a user. Add it there.
- **Role enum** — add the matching `UserRole` member in
  `backend/src/types/index.ts` so typed call sites resolve it.
- **Frontend role pickers** — add the role to the admin role dropdown
  (`frontend/src/app/admin/users/page.tsx`) and to the advanced IAM role
  suggestions (`frontend/src/components/advanced-iam/role-hierarchy-tab.tsx`).

### Route contract (frontend clients)

- The shared axios instance (`frontend/src/lib/api.ts`) has `baseURL` ending in
  `/api/v1`, so a client path **must** start with `/private/<module-slug>/…`
  to reach a controller mounted at `api/v1/private/<module-slug>`.
- `frontend/src/lib/api-client/client.ts` exposes an `APIClient` whose methods
  **unwrap** the axios envelope (`client.get()` resolves to the body). The
  shared `api` instance from `frontend/src/lib/api` does **not** unwrap
  (`api.get()` resolves to an `AxiosResponse`, so callers use `.data`). Do not
  mix the two in one file.
- Every client method must map to exactly one controller route, and every
  response interface must mirror the entity/DTO the route returns.

## Verification (memory-bounded)

A whole-project frontend `tsc` exceeds the available heap (329 workspace
screens). Verify with scoped configs instead:

- `backend/tsconfig.cycle-check.json` — the new backend modules plus the
  permission catalogue and shared types.
- `frontend/tsconfig.cycle-check.json` — the new pages plus the API client
  layer, shims and shared UI kit.
- `frontend/tsconfig.changed-check.json` — the legacy screens, admin screens
  and the API clients touched by the cycle.
- `frontend/tsconfig.wide-check.json` — the full sweep; run it when host
  memory allows, or split it into `tsconfig.chunk-N.json` slices.

On Windows, redirect compiler output to a file
(`> $env:TEMP\out.txt 2>&1`) — piping `tsc` into `Select-String` or
`Format-Default` triggers a PowerShell `OutOfMemoryException`.

## Deliverable per agent
1. All backend files under the assigned module slug.
2. Frontend API client file and page file.
3. A short report listing: module class name, service/controller class names, entity table names, endpoint paths, and any integration notes. Do not claim tests were run unless actually run.
