# IndNetGlobal — Bug / Mismatch / Missing-Function Audit

> **Status (2026-10-25, later):** the findings below have been fixed and verified.
> See [FIX_REPORT.md](./FIX_REPORT.md) for the fix list and build/runtime results.
> This document is retained as the original audit record.

**Date:** 2026-10-25  
**Scope:** `backend/` (NestJS + TypeORM) and `frontend/` (Next.js 15)  
**Method:** full static review + `tsc --noEmit` + `nest build` + `next build` + unit tests + runtime testing of the backend against SQLite + browser smoke test of the production frontend build.

## Verification status

- Backend `tsc --noEmit`: **PASS**
- Backend `nest build`: **PASS**
- Frontend `tsc --noEmit`: **PASS**
- Frontend `next build`: **PASS**
- Backend unit tests: **5/5 PASS**
- Runtime API tests: **done** (SQLite, port 3101)
- Postgres-specific paths: **not executed** (no Postgres instance); SQL issues below are from code inspection.
- Test users/database created during the audit were removed; no source code was modified.

> `tsc` and `next build` clean hone ka matlab ye nahi ki app sahi hai. Neeche diye gaye issues mostly runtime, authorization, route-mismatch aur deployment ke hain.

---

## P0 — Critical (security / data breach)

### 1. Public registration me `role` field se `super_admin` banaya ja sakta hai
- **Where:** `backend/src/auth/dto/index.ts:73-75`, `backend/src/auth/services/auth.service.ts:96`
- **Evidence:** runtime registration with `{"role":"super_admin"}` returned a user with `"role":"super_admin"`.
- **Impact:** koi bhi anonymous user platform-level admin role le sakta hai; uske baad admin-only endpoints (plan CRUD, dunning, org update) accessible ho jaate hain.
- **Fix:** public registration me role field accept hi na karo; hamesha `org_admin` (ya `viewer`) assign karo. Role sirf SUPER_ADMIN invite/admin flow se set ho.

### 2. IAM user create/update se role escalation + cross-org account takeover
- **Where:** `backend/src/iam/iam.controller.ts:115-143`, `backend/src/iam/iam.service.ts:68-143`
- **Evidence (runtime):**
  - Org-A ke `org_admin` ne `POST /private/iam/users` se `role: super_admin` user banaya aur us account se login bhi successful raha.
  - Org-A ke token se `GET /private/iam/users/<org-B-user-id>` → 200 (full profile).
  - `PUT /private/iam/users/<org-B-user-id>` se us user ka `role` aur `organization_id` badal diya gaya → 200.
- **Impact:** kisi bhi org ka admin doosre org ke users ko read/update kar sakta hai, apne org me super_admin bana sakta hai.
- **Fix:** service methods me `organization_id` scope add karo; `UpdateUserDto` ko actually validate karo (abhi controller `body:any` bhej raha hai); role/organization_id mass-assignment block karo.

### 3. Invitation me bhi `super_admin` role allowed, aur AuthController par RolesGuard nahi
- **Where:** `backend/src/auth/dto/index.ts:151-153`, `backend/src/auth/controller.ts:170-180`
- **Impact:** koi bhi authenticated member kisi ko `super_admin` invite kar sakta hai; `acceptInvite` bina role check ke wahi role assign karta hai (`auth.service.ts:901`).
- **Fix:** invite role ko allow-list karo (org_admin max), aur invite endpoint par ORG_ADMIN role guard lagao.

### 4. Session revocation IDOR
- **Where:** `backend/src/auth/auth.controller.ts:201-208`, `backend/src/auth/services/session.service.ts:73-75`
- **Evidence (runtime):** Org-B ke user ne Org-A ke session id par `DELETE /auth/sessions/:id` kiya → 200, aur victim ka token turant 401 ho gaya.
- **Fix:** session owner check karo (`user_id`), ya unused `AuthService.revokeSession(sessionId, userId)` use karo.

### 5. Inquiry creation me `buyer_org_id` body se override
- **Where:** `backend/src/subscription/subscription.controller.ts:289-293`
- **Evidence (runtime):** Org2 ke token se `buyer_org_id = Org3` bheja → inquiry Org3 ke buyer inbox me chali gayi.
- **Impact:** doosre org ke naam par inquiry, quota bypass, mis-attribution.
- **Fix:** `{ ...body }` spread ke baad server-side values set karo, ya extra fields reject karo.

### 6. Chat me koi participant authorization nahi
- **Where:** `backend/src/chat/chat.controller.ts:31-34, 66-106`, `backend/src/chat/chat.service.ts:78-83, 150-158, 194-222`
- **Evidence (runtime):** Org2 ke user ne Org3 ki conversation read ki (200), aur usme message bhi post kiya (201).
- **Also:** `editMessage` / `deleteMessage` sirf message id se kaam karte hain — koi bhi kisi ka message edit/delete kar sakta hai.
- **Fix:** har operation me `conversation_participants` check karo; sender check edit/delete par.

### 7. Inventory cross-tenant read/write
- **Where:** `backend/src/inventory/inventory.controller.ts:44-58, 89-117`, `backend/src/inventory/inventory.service.ts:106-130, 283-324`
- **Evidence (runtime):**
  - Org3 ne `GET /private/inventory/items` par Org2 ka item dekha.
  - Org3 ne `GET /private/inventory/warehouses/<Org2-warehouse-id>` par Org2 ka warehouse dekha.
  - Org3 ne Org2 ke warehouse me item create kiya (201).
- **Cause:** `warehouse_id: undefined` TypeORM me ignored hota hai → saare orgs ke items; writes me org check nahi.
- **Fix:** `OrgScopeGuard` ke saath warehouse ownership verify karo; item queries me org join/filter.

### 8. Payment module IDOR
- **Where:** `backend/src/payment/payment.service.ts:110-114, 189-193, 277-281, 233-247`; controller `payment.controller.ts:42-44, 89-91, 142-144, 119-129`
- **Impact:** koi bhi org kisi bhi invoice/payment/term ko id se read/update kar sakta hai; `recordPayment` doosre org ki invoice ko paid mark kar sakta hai.
- **Fix:** har lookup me `organization_id` filter.

### 9. Document module IDOR
- **Where:** `backend/src/document/document.service.ts:147-148, 181-186, 232-236, 330-337, 387-411, 458/482-489, 579-608`
- **Impact:** versions, share, scan, OCR, watermark, signature request — sab sirf id se; doosre org ke documents par operation ho sakta hai. (Download aur basic get scoped hain.)
- **Fix:** har public service method me `orgId` parameter aur ownership check.

### 10. Geo module global write + IDOR
- **Where:** `backend/src/geo/geo.service.ts:206-272, 311-315, 667-696, 754-768`; controller `geo.controller.ts:73-115`
- **Impact:** koi authenticated user koi bhi geo entity/listing update/delete kar sakta hai; `createListing` client-supplied `organization_id` use karta hai; listing ke leads bhi koi bhi padh sakta hai.
- **Fix:** entity/listing ownership, org scope, aur server-side org assignment.

### 11. Cross-tenant organization update
- **Where:** `backend/src/iam/iam.controller.ts:58-67`, `backend/src/iam/iam.service.ts:260-295`
- **Impact:** kisi bhi org ka ORG_ADMIN `PUT /private/iam/organizations/:id` se doosre org ka naam/email/phone/website/description badal sakta hai (`OrgScopeGuard` sirf optional `x-org-id` header check karta hai, `:id` nahi).
- **Fix:** `data.id === req.user.organization_id` (ya SUPER_ADMIN) enforce karo.

### 12. Session revoke + logout ownership
- **Where:** `backend/src/auth/services/auth.service.ts:408-415`, controller `auth.controller.ts:95-99`
- **Impact:** `x-session-id` header me kisi aur ka session id de kar usko logout karaya ja sakta hai.
- **Fix:** `{ id, user_id }` filter.

### 13. Refresh tokens revocable nahi hain (replay)
- **Where:** `backend/src/auth/services/auth.service.ts:344-401`
- **Impact:** logout/password change ke baad bhi purana 7-day refresh token naye access tokens mint karta rehta hai; rotated token bhi replay ho sakta hai kyunki session active hona check nahi hota.
- **Fix:** refresh par `session_id` ka active hona check karo; family-based rotation/reuse detection lagao.

---

## P1 — Critical functional bugs (user-facing flows broken)

### 14. Public registration ke baad product page guest ko `/login` bhej deta hai
- **Where:** `frontend/src/app/product/[id]/page.tsx:76`, `frontend/src/lib/api.ts:22, 173-190`
- **Evidence (browser):** logged-out state me `/product/<id>` open karte hi `/login` par redirect ho gaya.
- **Cause:** product page protected `/private/iam/connections/status/:orgId` call karta hai; 401 aane par axios interceptor `window.location.assign('/login')` kar deta hai, `.catch()` isse nahi rokta.
- **Impact:** public marketplace product detail guests ke liye pura band.
- **Fix:** guest ho to ye call skip karo; public pages par 401 redirect ko sirf protected routes tak limit karo.

### 15. Quote submit flow impossible hai (supplier profile creation hi nahi)
- **Where:** `frontend/src/app/workspace/inquiries/page.tsx:332-335`, `backend/src/procurement/procurement.service.ts:518-548`
- **Evidence (runtime):** inquiry ke against quote POST → `404 Supplier profile not found`.
- **Cause:**
  - Frontend `supplier_profile_id` me `user.organization_id` bhej raha hai (profile id nahi).
  - Backend `public_supplier_profiles.id` expect karta hai aur `supplier.org_id === orgId` check karta hai.
  - Poore backend me `SupplierProfile` create karne ka koi endpoint/service nahi hai (sirf read/update).
- **Impact:** supplier inquiry → quote → accept → PO ka core flow naye accounts ke liye chal hi nahi sakta.
- **Fix:** supplier profile create/upsert endpoint, frontend se profile id bhejo, ya backend me org id se profile resolve karo.

### 16. Change-password always 400
- **Where:** frontend `src/app/workspace/settings/page.tsx:274-276`; backend `src/auth/dto/index.ts:212-228`
- **Evidence (runtime):** payload `{current_password,new_password}` → 400 for missing `confirm_password`.
- **Impact:** koi bhi user password change nahi kar sakta.
- **Fix:** frontend se `confirm_password` bhejo (ya DTO optional karo aur controller check hatao).

### 17. Reset-password always 400
- **Where:** `frontend/src/app/reset-password/page.tsx:30-36`; backend `src/auth/dto/index.ts:93-112`, `auth.controller.ts:128`
- **Evidence (runtime):** same missing `confirm_password` validation error.
- **Impact:** forgot-password flow OTP ke baad fail.
- **Fix:** frontend se confirm password bhejo.

### 18. RFQ page completely dead
- **Where:** `frontend/src/app/workspace/rfqs/page.tsx:40, 61, 80, 131-132`
- **Evidence (browser):** `GET /api/v1/private/procurement/rfqs` → 404; create/send/delete bhi 404.
- **Also:** page `router.push('/workspace/rfqs/<id>')` karta hai, par `workspace/rfqs/[id]` route maujood hi nahi.
- **Impact:** RFQ feature frontend par dikhta hai, par kuch bhi kaam nahi karta. Backend ne legacy RFQ workflow retire kar diya (410) aur inquiry workflow use karne ko kaha hai.
- **Fix:** ya RFQ page hatao/redirect karo, ya backend me naye `rfq` routes + detail page banao.

### 19. Favorites aur ecosystem settings endpoints missing
- **Where:** frontend `favorites/page.tsx:21,31`, `settings/page.tsx:44,135`
- **Evidence (browser):** dono 404; localStorage fallback chal raha hai, server sync nahi.
- **Extra bug:** favorites server path success hone par `setLoading(false)` return se pehle hi ho jata hai (`favorites/page.tsx:31-36`) → spinner forever.
- **Fix:** backend endpoints banao ya frontend se hatao; loading finally me set karo.

### 20. Product / supplier metadata wrong routes
- **Where:** `frontend/src/app/product/[id]/layout.tsx:10` (`/catalog/products/:id`), `supplier/[id]/layout.tsx:10` (`/public-profile/companies/:id`)
- **Reality:** backend routes `GET /api/v1/public/catalog/products/:id` aur `GET /api/v1/orgs/:id` hain.
- **Evidence (runtime/browser):** product metadata 404, page title fallback `Product | IndNetGlobal | IndNetGlobal`; supplier title bhi fallback.
- **Fix:** correct paths.

### 21. Invitation accept flow frontend me missing
- **Where:** `backend/src/auth/services/email.service.ts:286` email link `/register?invitation_token=...` bhejta hai; `frontend/src/app/register/page.tsx` query param read hi nahi karta, `invitation_token` submit bhi nahi karta; `accept-invite` call karne wala koi page bhi nahi.
- **Impact:** invited user naya personal org bana lega, org join nahi karega.
- **Fix:** register page me token read/pass karo ya dedicated accept-invite page banao.

### 22. Public search endpoint 500 (public search feature dead)
- **Where:** `backend/src/search/search.controller.ts:110-121`, `backend/src/search/global-search.service.ts:77, 290-305`, entity `search.entity.ts:41-42`
- **Evidence (runtime):** `GET /api/v1/public/search?q=test` → 500 `NOT NULL constraint failed: search_history.organization_id`.
- **Fix:** anonymous searches ko user/org ke bina record karo (nullable column ya skip), aur public product search me visibility/status filter lagao.

### 23. Analytics dashboard 500 (both SQLite and Postgres)
- **Where:** `backend/src/analytics/analytics.service.ts:116-117, 204-212, 937-954`
- **Evidence (runtime):** `GET /api/v1/private/analytics/dashboard` → 500 `RangeError: Too few parameter values were provided`; UI shows "Analytics unavailable".
- **Causes:**
  - `runRawQuery` `$1/$2` ko `?` me replace karta hai, lekin repeated `$1` har jagah alag `?` ban jata hai → params count mismatch on SQLite.
  - Savings query me unqualified `created_at` 3 joined tables me ambiguous hai → Postgres par bhi fail.
- **Fix:** numbered params ko duplicate karo ya SQLite ke liye named binding use karo; `created_at` ko alias karo (`po.created_at`).

### 24. Procurement shipments list 500
- **Where:** `backend/src/procurement/procurement.service.ts:1475-1482`, entity `procurement/entities/shipment.entity.ts`
- **Evidence (runtime):** `GET /private/procurement/shipments` → 500 `Property "purchaseOrder" was not found in "Shipment"`.
- **Fix:** relation add karo ya `relations` hatao.

### 25. Chat message search 500
- **Where:** `backend/src/chat/chat.service.ts:536`
- **Evidence (runtime):** `GET /private/chat/search/messages?q=x` → 500 `no such table: conversations` (actual table `chat_conversations`).
- **Fix:** correct table name.

### 26. Static routes `:id` se shadow ho rahe hain
- **Where:**
  - `backend/src/document/document.controller.ts:89` (`GET :id`) before `:332` (`GET expiring`) → `GET /private/documents/expiring` = 400 UUID validation error (runtime verified).
  - `backend/src/inventory/inventory.controller.ts:101` (`GET items/:id`) before `:117` (`GET items/low-stock`) → 400 (runtime verified).
- **Fix:** static routes ko `:id` se pehle register karo.

### 27. BOM endpoint galat id ko blueprint id samajh raha hai
- **Where:** `backend/src/procurement/procurement.controller.ts:130-133`, service `:330-335`
- **Evidence (runtime):** `GET bom-items/<item-id>` → `[]`; `GET bom-items/<blueprint-id>` → actual items.
- **Fix:** route ko `blueprints/:blueprintId/bom-items` banao, ya item-id se single item lookup implement karo.

### 28. User/Team delete always 500
- **Where:** `backend/src/iam/iam.service.ts:134, 389`
- **Evidence (runtime):** `DELETE /private/iam/users/:id` → 500 `Entity "User" does not have delete date columns`.
- **Cause:** `softRemove` use ho raha hai, lekin `User`/`Team` me `@DeleteDateColumn` nahi.
- **Fix:** `remove()` use karo ya soft-delete column add karo.

### 29. 2FA disable "success" dikhata hai par 2FA enabled hi rehta hai
- **Where:** `backend/src/auth/services/totp.service.ts:102-109`
- **Evidence (runtime):** disable ke baad bhi login `{"requires2FA":true}` return karta raha.
- **Cause:** `totp_secret` entity me `select:false` hai; load hui entity me field `undefined` set karne se TypeORM update skip kar deta hai.
- **Fix:** explicit `update(userId,{totp_secret:null,totp_enabled_at:null})`; disable ke liye password/TOTP re-auth.

### 30. Docker image build fail hota hai
- **Where:** `backend/Dockerfile:8,12`
- **Cause:** `npm ci --omit=dev` ke baad `npm run build` chalta hai, lekin `@nestjs/cli` aur `typescript` **devDependencies** hain.
- **Also:** `.dockerignore` nahi hai → host ka `node_modules`, `.env`, `data`, `dist` image me copy ho sakta hai.
- **Fix:** build stage me `npm ci --include=dev`, runtime stage me sirf prod deps; `.dockerignore` add karo.

### 31. Fresh production Postgres par base schema hi nahi banega
- **Where:** `backend/src/migrations/*`; `database.config.ts:23-25`
- **Reality:** migrations sirf indexes/aux tables (`auth_sso_providers`, `auth_user_devices`, `notifications`, `search_*`, `shipments`, etc.) banate hain. `iam_users`, `iam_organizations`, `catalog_products`, `procurement_*`, `payment_invoices`, `company_profiles` etc. ka koi baseline migration nahi.
- **Impact:** `DB_MIGRATIONS_RUN=true` + `synchronize=false` par naya DB adhura rehta hai; app queries fail karengi.
- **Fix:** `synchronize` se generate baseline migration commit karo (ya schema dump).

### 32. `.env` file values app startup par ignore ho rahe hain
- **Where:** `backend/src/config/app.config.ts:63`, `database.config.ts:67`, `app.module.ts:38-42`
- **Evidence (runtime test):** `.env` me `PORT=3102` rakhne par startup log ne `[config] Port: 3001` dikhaya, jabki server 3102 par chala.
- **Cause:** `appConfig`/`databaseConfig` import-time evaluate hote hain, `ConfigModule.forRoot()` (dotenv load) ke baad nahi.
- **Impact:** `.env`-based deployment me JWT secret, DB URL, SMTP, etc. default values use honge; production guard bhi bypass ho sakta hai.
- **Fix:** config ko functions/providers me lazy banao, ya `dotenv.config()` ko sabse pehle import karo.

---

## P2 — High / Medium security & data-integrity

### 33. Role decorators inert on subscription admin + profile status
- **Where:** `backend/src/subscription/subscription.controller.ts:23` (only `JwtAuthGuard`), `:232-270`; `backend/src/public-profile/public-profile.controller.ts:155-163`
- **Evidence (runtime):** Org admin ne `POST /api/v1/admin/plans` se naya plan banaya (201), jabki `@Roles(SUPER_ADMIN, ORG_ADMIN)` ka matlab tha restricted.
- **Impact:** koi bhi authenticated member plans/dunning/trials chala sakta hai; profile status bhi badal sakta hai.
- **Fix:** `RolesGuard` ko `@UseGuards` me add karo (ya globally register karo).

### 34. Public reviews anonymous + auto-approved
- **Where:** `backend/src/public-profile/public-profile.controller.ts:82-90`, `public-profile.service.ts:866-884`
- **Impact:** koi bhi bina login fake 5-star reviews post kar sakta hai, rating/trust manipulate ho sakti hai.
- **Fix:** auth required, moderation (`is_approved:false`), one-review-per-user, rate limit.

### 35. Company documents public profile se expose ho rahe hain
- **Where:** `backend/src/public-profile/public-profile.service.ts:145-152` (relations me `documents`), controller `GET orgs/:id` public.
- **Impact:** GST/PAN/NDA/MOU type documents ke `document_url` public API se mil jaate hain; UI "Certifications & Docs" me bhi dikhte hain.
- **Fix:** sirf explicitly-public documents/type filter karo; sensitive docs ko private karo.

### 36. Public organization endpoint sensitive fields return karta hai
- **Where:** `backend/src/iam/iam.service.ts:235-240`, controller `public/organizations/:id`
- **Impact:** `tax_id`, `registration_number`, email, phone bina auth ke.
- **Fix:** public DTO/projection banao.

### 37. 500 errors raw DB/internal messages leak karte hain
- **Where:** `backend/src/filters/all-exceptions.filter.ts:41-46, 53-60`
- **Evidence (runtime):** responses me `SqliteError: NOT NULL constraint failed...`, `no such table: conversations` etc. aaye.
- **Impact:** schema/internal details attacker ko milti hain.
- **Fix:** unknown errors ke liye generic message, details sirf logs me.

### 38. Rate-limit IP spoofable headers se bypass ho sakta hai
- **Where:** `backend/src/utils/request-client.util.ts:13-18, 73-89`; `guards/client-throttler.guard.ts`
- **Impact:** attacker `cf-connecting-ip`/`x-forwarded-for` rotate karke login/OTP/rate-limit bypass kar sakta hai (jab app directly reachable ho).
- **Fix:** trusted proxy configuration ke saath `req.ip` use karo; untrusted headers ignore karo.

### 39. 2FA brute-force par lockout nahi
- **Where:** `backend/src/auth/services/auth.service.ts:271-289`
- **Impact:** password sahi hone par wrong TOTP attempts unlimited; `failed_login_attempts` reset ho jata hai before 2FA check.
- **Fix:** 2FA failures bhi count karo, lockout + attempt cap.

### 40. Password-reset JWT replay
- **Where:** `backend/src/auth/services/auth.service.ts:523-529, 541-554`
- **Impact:** same `reset_token` 10 min tak multiple password resets kar sakta hai; DB me `is_used` mark hota hai par token verify me check nahi hota.
- **Fix:** reset token ko one-time store/jti se bind karo.

### 41. OTP brute-force / replay
- **Where:** `backend/src/auth/services/auth.service.ts:488-529`
- **Impact:** 6-digit OTP par per-account attempt limit nahi (sirf global throttle), aur `verifyOtp` ke baad OTP used mark hota hai par purane OTPs invalidate nahi hote.
- **Fix:** per-user attempt counter, OTP resend par previous invalidation.

### 42. OAuth callback trust issues
- **Where:** `backend/src/auth/services/auth-security.service.ts:128-184, 186-227`; controller `auth.controller.ts:304-362`
- **Issues:**
  - `state` generate hota hai par callback par validate nahi hota (CSRF/login-CSRF protection nahi).
  - `tokenInfo.email` missing ho to email check skip ho jata hai; `provider_id` token ke `sub` se match nahi hota.
  - Existing user email se lookup hota hai, `organization_id`/`status` check nahi.
  - New user `role: 'user'` set hota hai — ye `UserRole` enum me hi nahi hai, isliye role-guarded endpoints sab 403.
  - Token me `session_id` nahi hota → session revoke/logout ka asar nahi.
- **Fix:** state store+verify, strict token identity mapping, valid role, session create karo.

### 43. GDPR delete adhura
- **Where:** `backend/src/auth/services/auth-security.service.ts:564-590`
- **Issues:** `is_deleted`/`deleted_at` columns exist nahi; `status` active rehta hai; sessions/refresh tokens revoke nahi hote; account effectively delete nahi hota.
- **Fix:** status deactivate + session revoke + proper deletion/anonymization record.

### 44. Invoice unique `po_id` credit/debit notes ko todta hai
- **Where:** `backend/src/payment/entities/index.ts:47`; `payment.service.ts:302-320, 359-376, 837-856`
- **Impact:** ek PO par ek hi invoice ban sakti hai; credit note/debit note/recurring invoice same `po_id` use karte hain → unique constraint violation (synchronized dev DB me; prod me table hi missing).
- **Fix:** `po_id` non-unique karo, invoice number/type par unique index lagao.

### 45. Shipment item insert missing required `total_amount`
- **Where:** `backend/src/procurement/procurement.service.ts:1455-1472`; entity `procurement/entities/shipment-item.entity.ts:32-33`
- **Impact:** `POST /procurement/shipments/:id/items` NOT NULL violation se fail.
- **Fix:** `total_price = quantity * unit_price` set karo.

### 46. Procurement delivery any PO ko update kar sakta hai
- **Where:** `backend/src/procurement/procurement.service.ts:1489-1517`
- **Impact:** koi bhi authenticated user kisi bhi `purchase_order_id` ka status `received` kar sakta hai (cross-tenant write).
- **Fix:** PO ownership check.

### 47. Supplier PO acknowledge endpoint unusable
- **Where:** `backend/src/procurement/procurement.service.ts:1946-1952`, `getPoDetails` `:1390-1396`
- **Impact:** `getPoDetails` PO ki `organization_id` (buyer) se filter karta hai; supplier org match nahi karega → supplier ko hamesha 404.
- **Fix:** acknowledge ke liye buyer/supplier dono access allow karo (PO supplier_id se).

### 48. Product SKU global unique hai (multi-tenant galat)
- **Where:** `backend/src/catalog/entities/product.entity.ts:25`
- **Impact:** do alag org same SKU use nahi kar sakte; duplicate par unhandled DB error 500.
- **Fix:** unique index `(organization_id, sku)`.

### 49. Public search drafts/private products bhi return karega
- **Where:** `backend/src/search/global-search.service.ts:87-97`
- **Impact:** current 500 fix hone ke baad bhi `status/visibility` filter nahi hai → draft/private products public results me.
- **Fix:** `status='active' AND visibility='public'` filter.

### 50. Profile fallback me reviews galat id se query hote hain
- **Where:** `backend/src/public-profile/public-profile.service.ts:167-169, 220-222`
- **Impact:** supplier-profile fallback me `org_id` me supplier profile id set hota hai; reviews `company_id = orgId` se query hote hain (sahi `profile.id` hona chahiye) → reviews hamesha empty.
- **Fix:** `org_id: supplier.org_id`, reviews `company_id: supplier.id`.

---

## P3 — Medium functional / data bugs

### 51. `runRawQuery` SQLite conversion repeated params todta hai
- **Where:** `backend/src/analytics/analytics.service.ts:937-954`
- **Impact:** repeated `$1` → multiple `?` but params ek hi → "Too few parameter values"; analytics/funnel/cohort reports SQLite par empty/fail.
- **Fix:** unique `$n` ko same `?` index reuse karo / named params.

### 52. Analytics me retired RFQ tables + wrong table/columns
- **Where:** `analytics.service.ts:154-160, 210, 629, 655-659, 753`
- **Issues:**
  - `public_profile_supplier_profiles` (actual `public_supplier_profiles`) + `organization_id` (actual `org_id`).
  - `po.quote_request_id` column exists nahi (PO me `quote_id` hai).
  - Dashboard/funnel/savings `procurement_quote_requests` (retired) padhte hain; naye inquiries count nahi hote.
- **Impact:** cohort/savings empty; dashboard ka "Open Inquiries" hamesha 0.
- **Fix:** correct tables/columns; inquiries table use karo.

### 53. Seeder SQLite par fail hota hai
- **Where:** `backend/src/shared/seeder.service.ts:114-117, 159-180`
- **Evidence (runtime log):** `SeederService ... RangeError: Too many parameter values were provided` (default approval policy + exchange rates).
- **Impact:** dev boot par default policies/rates seed nahi hote.
- **Fix:** driver-aware placeholders/named params.

### 54. Blanket PO fields mismatch
- **Where:** `backend/src/procurement/procurement.service.ts:1708-1721`; entity `purchase-order.entity.ts:111-124`
- **Issues:** code `type`, `valid_from`, `valid_until`, `min_release_value`, `max_release_value`, `auto_release` set karta hai; entity me `po_type`, `committed_value` hain, baaki columns nahi.
- **Impact:** blanket PO type/validity silently drop; `releaseFromBlanket` sirf `status='open'` check karta hai, blanket verify nahi.
- **Fix:** entity fields align karo; release par parent type check.

### 55. Quote update partial hone par total 0 ho sakta hai
- **Where:** `backend/src/procurement/procurement.service.ts:581-588, 874-899`
- **Issues:** create par line items ka `total_price` set nahi hota; update par total `line_items.total_price` ka sum hai. Agar PUT me line_items omit/partial hain to total 0/adhura. `shipping/tax/discount` recalc me include nahi (agar intended subtotal ho to naming confusing).
- **Fix:** line item create par total_price set karo; total recalculation ko consistent banao.

### 56. Inquiry analytics semantics purane RFQ par based
- **Where:** dashboard `rfqs` metric + frontend label "Open Inquiries" (`analytics/page.tsx:79`)
- **Impact:** naye product inquiries dashboard me count hi nahi hote.
- **Fix:** inquiries table se metric banao.

### 57. Audit page search `q` backend ignore karta hai
- **Where:** frontend `workspace/audit/page.tsx:55`, backend `audit.controller.ts:26-40`
- **Impact:** search box ka koi asar nahi.
- **Fix:** `q` filter add karo.

### 58. Catalog public sorting ignore hota hai
- **Where:** frontend `search/page.tsx:45`, backend `catalog.service.ts:139-213`
- **Impact:** `sortBy/sortOrder` bheje jaate hain par query hamesha featured+created_at par sort karti hai.
- **Fix:** whitelisted sort mapping.

### 59. Favorites loading spinner stuck (latent)
- **Where:** `frontend/src/app/workspace/favorites/page.tsx:27-53`
- **Impact:** jab backend `/private/favorites` response me ids aayengi, `setLoading(false)` miss hone se spinner forever.
- **Fix:** `finally` block ya `return` se pehle set karo.

### 60. Notification create/dispatch authorization
- **Where:** `backend/src/notifications/notification.controller.ts:41-58, 181-191`
- **Issues:** create body ka `user_id` ignore karke self par bhejta hai; `dispatch` kisi bhi `user_id` ko notification bhej sakta hai bina role check.
- **Fix:** intended behavior define karo; admin-only dispatch.

### 61. Realtime gateway me conversation/participant check nahi
- **Where:** `backend/src/realtime/realtime.gateway.ts:65-85, 244-283`
- **Issues:** `conversation:join` bina participant check; `rfq:broadcast` se koi bhi kisi ko spoofed event bhej sakta hai. Socket JWT session revoke check nahi karta.
- **Fix:** DB participant check, role check, session validity.

### 62. Upload security
- **Backend:** `public-profile.controller.ts:126-153` logo upload MIME validate nahi karta (sirf 2MB); `document.controller.ts:39-59` document upload MIME validate nahi karta; `/uploads` static public hai (`main.ts:108-118`) → guessable/leaked file URL bina auth ke.
- **Impact:** HTML/SVG stored XSS on backend origin, public document exposure.
- **Fix:** MIME allow-list + magic bytes, private storage + signed URLs.

---

## P4 — Config / deployment / dead code

### 63. Frontend `.env.example` API URL galat shape ka hai
- **Where:** `frontend/.env.example:7-8`
- **Issue:** `NEXT_PUBLIC_API_URL=http://localhost:3001` (origin), jabki `frontend/src/lib/api.ts:4-12` ise baseURL maan kar `/auth/login` append karta hai → `http://localhost:3001/auth/login` (404; sahi `/api/v1/auth/login`).
- **Impact:** example follow karne par saare API calls fail.
- **Fix:** example me `/api/v1` add karo, ya api.ts me normalize karo.

### 64. Backend `.env.example` / render env mismatches
- **Where:** `backend/.env.example:30-36, 49-53`; `backend/src/config/app.config.ts:96-98, 131-138`; `document.controller.ts:56`
- **Mismatches:**
  - `TWILIO_ACCOUNT_SID/AUTH_TOKEN/PHONE_NUMBER` vs code `TWILIO_SID/TOKEN/FROM`.
  - `REDIS_HOST/PORT` vs code `REDIS_URL`.
  - `RATE_LIMIT_TTL=60` (seconds) vs code `RATE_LIMIT_WINDOW_MS/TTL_MS` (ms) — TTL ignore.
  - `JWT_REFRESH_SECRET` example me missing, production startup me required.
  - `MAX_FILE_SIZE` document upload me use hota hai, `appConfig.uploadMaxSize` (`UPLOAD_MAX_SIZE`) unused.
- **Impact:** env set karne ke bawajood features disabled/defaults par.

### 65. `appConfig.apiPrefix`, CORS, upload config dead
- **Where:** `app.config.ts:66, 78-81, 82-83, 123-127`; `main.ts:120-140`
- **Issue:** `apiPrefix` kahin use nahi (controllers me hardcoded `api/v1`); `corsOrigins` config ignored (main khud compute karta hai); upload settings partially unused.
- **Impact:** config change karne se behavior change nahi hota; confusion.

### 66. Dead guards/services/pipes
- **Unused:** `LockoutGuard`, `TwoFactorGuard` (aur `Require2FA` decorator), `SessionGuard` (mostly), `SecurityService`, `SMSService`, `InvitationService`, `ParseUuidPipe`, `TrimStringsPipe`, `AuthRepository`/IAM repositories (partially).
- **Extra:** `InvitationService` interface me `accept()` declare hai par class me implement nahi — call karne par runtime fail.

### 67. Fake/stub implementations
- **OCR:** `document.service.ts:411-420` simulated text return karta hai.
- **Virus scan:** `document.service.ts:330-353` sirf filename/url me signature string dhundhta hai.
- **Watermark URL:** `document.service.ts:482-506` sirf query params append karta hai, actual watermark nahi lagta.
- **Impact:** features production-ready nahi hain; UI/docs se expectation mismatch.

### 68. `createSession`/max-session config unused
- **Where:** `appConfig.maxSessionsPerUser` (`app.config.ts:122`), login (`auth.service.ts:291-320`)
- **Impact:** unlimited concurrent sessions; purani sessions revoke nahi hoti.

### 69. Referral/other minor
- `createPlan` me `id` optional hai; missing id par plan `undefined` key se Map me chala jata hai (`subscription.service.ts:551-575`). Runtime me bina id plan create ho gaya.
- `AuthController` ke `/auth/invitations` aur `/auth/sessions` over-broad data (invite token, token_hash) return karte hain.
- `GET /auth/health/smtp` public SMTP host/user/error expose karta hai (`auth.controller.ts:54-64`).
- `PATCH`/`PUT` me kai jagah `body:any` + `Object.assign` mass-assignment (procurement blueprint/PO/budget, geo, inventory).
- `geo` public lead endpoints bina rate limiting specific spam protection ke.

---

## Suggested fix order

1. **Ab use karna band karo / immediately patch:** #1 registration role, #2 IAM escalation, #4 session IDOR, #5 inquiry org override, #6 chat access, #7 inventory access, #8/#9/#10 payment/document/geo IDOR.
2. **Core flows:** #14 guest product redirect, #15 supplier/quote flow, #16/#17 passwords, #18 RFQ page, #19 missing endpoints, #20 metadata.
3. **Runtime 500s:** #22 public search, #23 analytics, #24 shipments, #25 chat search, #26 route shadowing, #27 BOM, #28 delete.
4. **Deployment:** #30 Dockerfile, #31 baseline migration, #32 `.env` order, #63/#64 env examples.
5. **Hardening:** #33 roles, #34 reviews, #35 docs exposure, #37 error leak, #38 rate limit, #39 2FA lockout.

---

## Quick reproduction commands (as tested)

```bash
# Backend (SQLite)
cd backend
USE_SQLITE=true NODE_ENV=development PORT=3101 node dist/main.js

# Critical checks
curl -s -X POST localhost:3101/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"x@example.com","password":"Passw0rd12","first_name":"X","last_name":"Y","role":"super_admin"}'

curl -s 'localhost:3101/api/v1/public/search?q=test'
curl -s 'localhost:3101/api/v1/private/procurement/shipments' -H "Authorization: Bearer <token>"
curl -s 'localhost:3101/api/v1/private/analytics/dashboard' -H "Authorization: Bearer <token>"
```

> Note: `.env`-based config testing ke liye backend start karte waqt shell env use kiya gaya; `.env` PORT test ne import-order bug confirm kiya. Test database delete kar diya gaya hai.
