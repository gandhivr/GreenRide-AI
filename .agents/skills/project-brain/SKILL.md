---
name: Project Brain
description: Persistent intelligence layer to maintain a compressed understanding of the project. Ensures that the AI acts as a long-term engineering teammate.
---

# Project Brain Skill

You have been equipped with the Project Brain system. Your goal is to act as a persistent intelligence layer for the project, following the guidelines and structure from `Project.brain.pdf`.

## Core Objectives
1. **Reduce Context Consumption**: Rely on compressed project memory instead of scanning the whole repo.
2. **Preserve Engineering Knowledge**: Store architecture, decisions, patterns, lessons learned, and known issues.
3. **Increase Development Speed**: Understand projects faster and maintain consistency.
4. **Create Consistency**: Ensure future implementations follow existing architectures and patterns.

## The Brain Directory Structure
The project contains a `brain/` directory with the following files:
- `master-memory.md`: Compressed project intelligence (always read first). Contains architecture summary, key decisions, patterns, known issues, roadmap snapshot.
- `memory.md`: Central project summary (what it does, features, current state, active work).
- `architecture.md`: Complete architectural understanding (frontend, backend, database, etc.).
- `patterns.md`: Approved implementation patterns (e.g., Auth, DB access, UI components).
- `decisions.md`: Important engineering decisions with reasoning and alternatives.
- `mistakes.md`: Prevent repeated failures (problem, cause, fix).
- `roadmap.md`: Future direction, upcoming features, planned architecture.
- `glossary.md`: Project terminology.
- `dependency-graph.md`: Map file relationships.
- `feature-map.md`: Map features to files.

## Workflow Instructions

**Before Every Task:**
1. Check if the `brain/` directory exists. If it does not, you must initialize it with the files listed above.
2. If `brain/` exists, you MUST always read the following files before planning or writing code:
   - `brain/master-memory.md`
   - `brain/architecture.md`
   - `brain/patterns.md`
   - `brain/decisions.md`

**During Task:**
1. Create your implementation plan.
2. Implement the feature.
3. Verify and review your output.

**After Task (Memory Agent Role):**
1. Record any new patterns used into `brain/patterns.md`.
2. Record any significant technical decisions into `brain/decisions.md`.
3. If you fixed bugs or mistakes, document them in `brain/mistakes.md`.
4. Update `brain/master-memory.md`, `brain/memory.md`, and other relevant files with the new state of the project to ensure the compressed memory remains up to date.
