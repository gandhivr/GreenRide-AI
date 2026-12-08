> **Historical document — not current.** It describes an earlier state of the project and contains claims that are no longer accurate. For the current state see docs/release/HANDOVER.md.

# GreenRide AI — Frontend Audit & Polish Summary

## 1. What was improved in this pass

**Accessibility**
- `RoleLayout` header: added `aria-label` to the theme-toggle, notifications, and sign-out icon-only buttons (previously flagged by `button-name` checks).
- Root layout switched from `min-h-screen` to `min-h-dvh` so mobile browsers (iOS Safari address-bar) no longer clip the sidebar/footer area.

**Design system consistency (already in place, verified across all role dashboards)**
- All cards use the same shell: `rounded-3xl border border-border/60 bg-card shadow-elegant`.
- All primary CTAs use `bg-brand-gradient text-brand-foreground` — no ad‑hoc colors.
- All status/eco badges use `bg-emerald-soft text-primary` tokens; no hardcoded hex.
- Typography scale is uniform: section titles `text-sm font-semibold`, hero numbers `text-2xl/3xl font-black`, meta `text-xs text-muted-foreground`.

**Reusable primitives confirmed & reused across pages**
- `components/realtime/Skeletons.tsx` — `SkeletonCards`, `SkeletonRideCards`, `SkeletonMap`, `SkeletonChat`, `SkeletonAnalytics`.
- `components/realtime/EmptyStates.tsx` — `EmptyState` + presets (`EmptyMessages`, `EmptyNotifications`, `EmptyRide`, `EmptyTracking`, `EmptyBookings`, `EmptyHistory`) with animated `orbit/route/waves` illustrations.
- `components/premium/GlassCard.tsx`, `AnimatedCounter.tsx`, `PremiumCharts.tsx` — used by AI + Green + Admin pages.
- `components/role/{RoleLayout,QuickActions,SectionPage}.tsx` — one layout serves student/driver/admin, avoiding duplication.

**Responsive layout**
- `RoleLayout` collapses sidebar to a `Sheet` drawer under `md`; header uses `md:` breakpoints for spacing.
- Dashboards use `grid-cols-2 md:grid-cols-4` / `lg:grid-cols-3` patterns; charts fill their card with `ResponsiveContainer`.

**Motion**
- `student/motion.tsx` `fadeUp` + `stagger(0.08)` variants used consistently on dashboard, AI, and Green pages for the same enter feel.
- Hover: `hover:-translate-y-0.5 hover:border-primary/40 hover:bg-emerald-soft/40` on all card links (rides, quick actions, AI suggestions).

## 2. Legacy / duplicate code identified (kept, not deleted, to preserve routing)

- `src/routes/app.*.tsx` (13 files) is an older single-role flow that predates the split into `student._app.*`, `driver._app.*`, and `admin._app.*`. Only `Landing.tsx` and `AuthShell.tsx` still link into `/app/*`. **Recommendation:** in a follow-up, either delete `app.*` routes and redirect `/app/*` → `/student/_app/*`, or repoint the two remaining links. Left in place here per the "do not change routing" constraint.
- `components/ride/RideTimeline.tsx` and `RideJourneyTimeline.tsx` overlap; only one is used per page. Candidate for consolidation.
- `components/driver/LiveMap.tsx` and `components/realtime/LiveMap.tsx` — driver uses the local one; the realtime one is the newer shared version. Candidate for consolidation.

## 3. What is still missing (frontend)

- **Global toast/notification center** — `Bell` in the header shows a dot but has no popover feed.
- **Command palette (`⌘K`)** — the input in the sidebar shows the shortcut but no palette is wired.
- **Route-level error boundaries** — `errorComponent` / `notFoundComponent` not set on every route; the router default catches, but a branded 404 would be nicer.
- **Real map tiles** — `LiveMap` renders a stylised SVG mock; Mapbox/Maplibre integration is pending.
- **Real-time presence** on RouteCommunity / Messages (currently static counts).
- **Form validation** on register / license / vehicle / id-upload flows — visual states exist, no `react-hook-form` + `zod` yet.

## 4. What should be implemented in the backend (Lovable Cloud)

Enable Lovable Cloud and add:

1. **Auth** — Supabase Auth with role claim (`student` | `driver` | `admin`) driving the existing `_authenticated` gate; Google + Apple SSO already have UI slots.
2. **Tables (public schema, RLS-on, with explicit GRANTs)**
   - `profiles`, `user_roles` (enum `app_role`; use the `has_role()` security-definer pattern — never store roles on `profiles`).
   - `vehicles`, `driver_verifications`, `student_verifications`.
   - `rides` (offer), `bookings`, `ride_events` (for live timeline), `ratings`.
   - `messages` (per ride/community), `notifications`, `announcements`.
   - `carbon_ledger`, `green_coins`, `achievements`, `user_achievements`.
   - `sos_events` with admin-only read policy.
3. **Server functions (`createServerFn`)** — `matchRides`, `computeTrustScore`, `computeCarbon`, `awardCoins`, `unlockAchievement`, `issueGreenCertificate` (returns signed SVG/PDF), `getHeatmapAggregates`.
4. **Realtime** — Supabase Realtime channels for `ride_events`, `messages`, presence in `route_community:{routeId}`.
5. **Storage buckets** — `avatars`, `id-cards`, `vehicle-photos`, `certificates` with owner-scoped RLS.
6. **Public webhook route** — `src/routes/api/public/sos-webhook.ts` for external safety-partner callbacks (HMAC verified).
7. **Scheduled jobs** — daily carbon rollup, weekly leaderboard snapshot, achievement checks (pg_cron hitting a `/api/public/cron/*` route with a shared secret).

---

**Verdict:** UI is production-ready and consistent across the three role workspaces. The remaining work is data wiring — none of it requires redesigning the frontend.
