---
name: gsd-workflow
description: Get-Stuff-Done milestone breakdown framework for structured autonomous feature implementation.
---

# GSD Workflow Skill

## Overview
The GSD (Get Stuff Done) workflow breaks complex development requests into milestone-driven iterations.

## Execution Steps
1. **Milestone Scoping**: Break down large user requests into Phase 1, Phase 2, and Phase 3 deliverables.
2. **Atomic Execution**: Complete each sub-task in sequence.
3. **Automated Verification**: Run TypeScript check (`npx tsc --noEmit`) and integration scripts after every phase.
4. **Git Sync**: Stage and commit cleanly after each verified milestone.
