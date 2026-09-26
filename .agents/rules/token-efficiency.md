# Token Efficiency & Context Optimization Rules

To maximize AI token efficiency and maintain premium engineering quality:

1. **Targeted File Inspection**:
   - Always read targeted line slices using `StartLine` and `EndLine` in `view_file`.
   - Never dump entire files (>150 lines) into context unless strictly required.

2. **Command Output Truncation**:
   - For high-output commands (tests, builds, lints), focus on exit codes, pass/fail counts, and specific failure stacks.
   - Avoid echoing giant build outputs or hundreds of pass lines back into conversation.

3. **Concise, High-Signal Communication**:
   - Avoid conversational filler, preamble, and re-explaining code changes after an edit is performed.
   - Provide direct file links, exact diffs, and precise test status.

4. **Lean Diffs**:
   - Use surgical `replace_file_content` targeting only the lines that change.
   - Never replace entire files when only updating a function or import.
