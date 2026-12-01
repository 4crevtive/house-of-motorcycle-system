<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Architecture rules (HOUSE OF MOTORCYCLE — بيت الموتسيكلات)

- Brand identity lives in `src/lib/brand.ts`; page metadata uses `brandPageMeta` from `src/lib/route-meta.ts`. The brand is بيت الموتسيكلات / House of Motorcycle.
- Branches are prepared only: `/admin/branches` lists and manages branch records, but switching the active branch in operations and transferring documents between branches are not activated. `/scan` is a placeholder interface; vehicle scanning must not be wired up until management approves.

- Keep `/` as a replace redirect to `/auth` rather than a landing page, so the entry URL opens login without adding a redundant history entry.

- Business rules live in the database: multi-step actions are SQL functions (`create_lead`, `assign_lead`, `receive_vehicle`, `pass_unit_inspection`, `transfer_unit`) called via `supabase.rpc` — keeps each business action atomic in one transaction.
- Permissions are enforced by RLS using role helpers (`has_role`, `is_manager`, `is_crm_user`, `can_manage_inventory`, `can_see_cost`); UI hiding in `src/lib/session.ts` only mirrors them — never rely on the UI alone.
- Roles live only in `public.user_roles` (enum `app_role`); the first account to sign up becomes owner via the `handle_new_user` trigger. Additional employee accounts are created from `/admin/users` through the `createEmployeeAccount` server function (`src/lib/admin-users.functions.ts`), which verifies the caller is `owner`/`general_manager` and uses the server-only service role; only `owner` may grant `owner`.
- Purchase cost is stored in a separate table (`vehicle_unit_costs`) readable only by cost roles, so moderators/sales cannot read it through the API.
- Ledger-style tables (`inventory_movements`, `lead_activities`, `lead_stage_history`, `lead_assignments`, `audit_logs`) are append-only: no update/delete grants.
- Sensitive tables get the generic `audit_row()` trigger; new sensitive tables must add it too.
- Pure business vocabulary/rules for the UI (labels, phone normalization, follow-up state, permission checks) live in `src/lib/domain.ts` with tests in `src/lib/domain.test.ts`; `normalizePhone` must match SQL `public.normalize_phone`.
- Signed-in pages live under `src/routes/_authenticated/` and render inside `AppShell`; menu items and their role gates are defined in `src/components/app/nav.ts`. `/modules/$module` only redirects old links.
- UI is Arabic RTL (`<html dir="rtl" lang="ar">`), dark brand theme tokens in `src/styles.css`.
- Sales tables (`reservations`, `sales_invoices`, `sales_invoice_lines`, `payments`) are read-only via the API; every write goes through SECURITY DEFINER commands with explicit role checks — keeps unit status, lead stage and money consistent in one transaction.
- Management-adjustable business limits live in `public.app_settings` (read via `get_setting`), never hardcoded in SQL or UI; `invoiceApproval`/`discountLimitPct` in `domain.ts` must match SQL `create_invoice`/`discount_limit_pct`.
- Installment paid/overdue state is derived, not stored: payments on the invoice since `base_paid` are allocated oldest-first to the current schedule version (`allocateSchedule` in `domain.ts`); rescheduling adds a new version and keeps old rows.
- Cashbox balance is derived from verified payments whose method maps to the cashbox plus append-only `cash_movements`; never store a running balance.
- Generate page metadata through the shared branded helper so titles and social previews stay consistent across routes.
