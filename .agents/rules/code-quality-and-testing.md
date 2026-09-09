# Code Quality & Verification Standards

## 1. Zero-Regression Verification
- **Type Safety Mandatory**: Always run `npx tsc --noEmit` on modified modules (backend and `GreenRidemainV1`) before completing tasks.
- **Empirical Proof**: Never declare a feature or bugfix complete without running concrete unit/integration tests or verifying HTTP response status.

## 2. Code Quality & Standards
- Preserve existing comments, docstrings, and established naming patterns.
- Ensure strict control flow scoping and proper null checks.
- Do not swallow errors with empty `catch` blocks or return dummy mock data when real data is available.
