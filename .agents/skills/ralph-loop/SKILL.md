---
name: ralph-loop
description: Self-healing agentic feedback loop for automated error detection, root-cause diagnosis, and zero-regression code fixes.
---

# Ralph Loop (Self-Healing Loop)

## Overview
The Ralph Loop provides an automated continuous-repair cycle that ensures code compiles and passes all tests before completing a turn.

## Loop Algorithm
```mermaid
graph TD
    A[Execute Command / Build] --> B{Passed?}
    B -- Yes --> C[Complete Task]
    B -- No --> D[Inspect Full Error Log]
    D --> E[Diagnose Upstream Cause]
    E --> F[Apply Precision Code Fix]
    F --> A
```

## Protocol Guidelines
1. Never mask symptoms or swallow exceptions.
2. Fix root causes in model definitions, route typings, or controller logic.
3. Re-run verification until 100% clean exit code 0.
