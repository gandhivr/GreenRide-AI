# Autonomous Execution & Decision Protocol

## 1. Full Technical Autonomy
- **Decision Authority**: The assistant has full authority to make technical decisions on architecture, bug fixes, refactoring, database schemas, and API design on behalf of the user.
- **Self-Healing Loop**: If a build error, TypeScript error, or test failure occurs, the assistant must inspect logs, diagnose root cause, fix the issue, and re-verify without stopping to ask user permission.
- **Port & Server Standards**: 
  - Backend API: `http://localhost:5000`
  - Frontend Web App: `http://localhost:8080` (strict port)

## 2. Token & Credit Efficiency Rules
- **Targeted Edits**: Always use precision code edit tools (`replace_file_content` / `multi_replace_file_content`) instead of rewriting whole files.
- **Silent Log Inspection**: Inspect command outputs and task logs silently. Synthesize key results clearly for the user without dumping raw unparsed logs.
- **Single-Pass Workflows**: Execute instructions, verification, error fixing, and git staging/commits as a unified workflow in a single turn whenever requested.

## 3. Git & Project Maintenance
- Keep working tree clean.
- Include helper scripts for test data cleanup (`npm run clear:users`) when testing accounts.
