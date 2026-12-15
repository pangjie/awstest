# Repository guidance

- Keep the application minimal and runnable with `docker compose up --build`.
- Never commit credentials, generated `.tfvars`, Terraform state, database dumps, or runtime environment files.
- Preserve the separation between `/health/live` and `/health/ready`.
- Database changes must be backward-compatible with the previous application image so automatic rollback remains possible.
- Run `npm run check` before handing off changes.
- Infrastructure changes require `terraform fmt`, `terraform validate`, and a reviewed `terraform plan` before apply.
- Production deployments use GitHub OIDC and SSM. Do not add long-lived AWS keys or open SSH port 22.
- Work locally by default. Do not push to GitHub, trigger a deployment, or mutate AWS unless the user explicitly requests that exact action; treat push and deploy as separate approvals.

## Parallel code review

- For implementation changes, run this review before handoff and before a requested commit, push or PR. Reuse a completed review for the same diff. Skip review for questions and documentation-only edits unless explicitly requested.
- For 常规审查, review the task's staged, unstaged and new files against HEAD. For 上线审查 or a PR, review the full change from the merge base with the target branch (normally origin/main), including any local changes intended for the PR. State the baseline and any gaps.
- Spawn three independent read-only subagents in parallel. Give each the exact checkout path, original requirements, review scope and relevant business constraints. Ask each to inspect the diff and affected callers independently. Reviewers must not edit files, write to databases, access secrets, push, deploy or change AWS.
  1. Business correctness: check the requested behavior, edge cases and existing workflows. Trace affected inventory, attendance, timekeeping, wave and reporting rules across screens, imports and exports.
  2. Security and data integrity: check permissions, API authentication, validation, concurrent writes, retries, transaction boundaries, resource limits and rollback compatibility.
  3. Quality and regression: check test gaps, existing callers, UI state and lifecycle, unnecessary queries, duplicate logic, dead code and unjustified complexity.
- Wait for all three reports. Require a file and line, trigger, observable impact and evidence for each finding. The main agent verifies findings against the code or a focused reproduction, removes duplicates and labels unconfirmed concerns separately. Report incomplete coverage if a reviewer is unavailable.
- Block submission on confirmed P0 (data loss, severe access failure or outage) and P1 (material business or reliability regression). Prioritize P2 maintainability and performance findings by impact. Leave cosmetic P3 items optional.
- Only the main agent makes fixes within the authorized scope. For review-only requests, report findings and stop. After fixes, recheck affected paths and run the project checks. Summarize confirmed findings, unresolved risks and verification results. Review never grants permission to commit, push, merge or deploy.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
