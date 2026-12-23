# Design Specification: Portal V2 — Owner-Only Admin Lockdown, Payment Ledger, Live Headcounts & Accessible UX

**Date**: 2026-12-23  
**Status**: Approved & Active  
**Target Project**: NIT7ER Academy (`nit7er-academy`)

---

## 1. Objectives

1. **Strict Single-Owner Admin Lockdown**: Admin access (`/portal/admin`, `/api/portal/admin/*`, and DB RLS `is_portal_admin()`) is hard-locked exclusively to `qaasimkids6@gmail.com`. Remove all UI/API controls that could promote any other account to Admin, block `/portal` and `/api/portal/` in `robots.ts`, and remove public "Director Portal" labels.
2. **GTBank Transfer + Admin Manual Payment Ledger**: Display NIT7ER's official bank transfer details (`QAASIM FALADE ABDULLAH ADIGUN`, `0937272100`, `Guaranty Trust Bank (GTBank)`) with 1-click copy on the `/apply` confirmation card and `/portal` Pending Verification card so students transfer and send WhatsApp receipts. Track `payment_status` (`unpaid | partial | paid | scholarship`), `amount_paid_ngn`, `payment_note`, and `paid_at` on `portal_preapproved_emails` and `portal_enrollments` with automatic carryover on student sign-up.
3. **Real Student & Per-Program Headcounts**: Exclude admin accounts from student enrollment metrics. Show total real students (signed-up vetted, pre-whitelisted awaiting sign-up, pending verification), payment breakdown + total recorded tuition (`₦`), and interactive per-program headcount chips clickable to filter the roster.
4. **Focused Enrolled-Only Student Portal (`/portal`)**: Students see **only** their actively enrolled track(s) and **only** content currently offered for that track. Single-track students get a clean course header (no redundant track switcher) and clean accessible tabs (`Classes`, `Homework`, `Projects`, plus `Updates` only when announcements exist). Owner Admin gets a dedicated *"Preview Student View"* track selector plus 1-click return to `/portal/admin`.
5. **Accessible, Calm UI**: High-contrast `font-sans` readable text, explicit `<label htmlFor>` associations, `min-h-[44px]` touch targets, `role="tablist"` keyboard tabs, `aria-live="polite"` notifications, and focused sub-tabs in Admin Content Publishing.
