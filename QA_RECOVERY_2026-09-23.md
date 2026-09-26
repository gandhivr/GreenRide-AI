# Recovery verification — September 23, 2026

This report supersedes historical blanket claims of full browser verification. The working tree contains earlier recovery changes and remains uncommitted.

## Changes in this continuation

- Replaced unsupported landing-page campus adoption and usage counts with descriptions of available features.
- Replaced the unavailable women-only filter claim with seat-request functionality, removed the corresponding illustrative testimonial claim, and corrected the safety FAQ to describe the actual admin SOS workflow and location-sharing limits.
- Removed prefilled admin credentials and the nonexistent two-factor step from the admin login form. Reject non-admin responses and missing access tokens before persisting a session. Backend authorization remains authoritative.
- Preserved the starting tracked diff in `GREENRIDE_CONTINUE_20260923.patch`.

## Browser evidence

- Landing page loads at localhost:8080.
- Responsive menu opens and exposes student sign-in, driver portal, and registration links.
- Driver portal link opens the driver login form.
- Unauthenticated `/student/dashboard` redirects to `/login`.
- Corrected landing copy appears in the rendered page.

The browser control service initially timed out on `Page.navigate` and `Emulation.setFocusEmulationEnabled` at localhost:8085, then recovered. Subsequent isolated browser checks verified:

- Synthetic driver login; correct fixture vehicle, zero-ride dashboard, and `QA driver-a` sidebar identity.
- Driver logout returns to login; revisiting the driver dashboard while logged out redirects to login.
- Synthetic passenger login; zero-booking/reward dashboard, correct identity, and explicit unavailable weather/traffic notice.
- Route-preset search with a date returns a truthful empty result in the empty fixture database.
- Passenger access to `/admin/dashboard` redirects to the student dashboard.
- Synthetic admin login displays expected database counts (3 students, 2 verified drivers out of 3, no rides or bookings).
- Updated admin form displays the actual two-step flow and rejects a passenger account with an explicit error.
- Valid admin credentials still open the admin dashboard after the form fix.

Remaining manual coverage: a complete publish/request/accept/board/start/complete ride journey, multi-client chat, actual device GPS, SOS resolution, and document-upload/OTP onboarding were not re-exercised end to end in this continuation. Automated coverage is separate from these manual checks. Do not label the entire MVP manually verified.

## Automated evidence

The backend build passed. The isolated regression runner reports **23 suites PASS, 0 FAIL**, including recovery API, authentication/onboarding, ride lifecycle/security/discovery/bookings/execution/rollback, corridor matching, SOS, GPS, chat, notifications, leaderboard, and analytics. Per-suite logs and exit codes are saved under `backend/logs/recovery/`; no assertion total is inferred from output formatting.

Frontend typecheck and final production build both passed after the admin form change (exit code 0). The build retains non-fatal bundling/plugin warnings; full output is in `GreenRidemainV1/build-recovery-20260923.log`.

Current verdict: automated regression and builds pass; full manual E2E coverage remains incomplete. The isolated QA frontend at localhost:8085 and API at localhost:5015 use a disposable test database.

No commit, push, deployment, or mutation of real application data was performed.
