---
name: aporaviz-gift
description: Build or modify ApoRaviz_Gift features involving guest drafts, media limits, template composition, payment unlock, expiry, renewal, or cleanup lifecycle. Do not use for generic Angular/NestJS work outside this product.
---

# ApoRaviz Gift Domain Rules

Read `AGENTS.md`, `spec-summary.md`, and the relevant section of `docs/architecture.md` before changing product behavior.

## Preserve These Invariants

- Treat the edit token as a password: store only its hash server-side and never place it in logs or query strings.
- Enforce draft expiry, media type/size/count, payment transitions, and public visibility on the API; client checks are UX only.
- Never unlock a gift from a browser redirect. Mock success or a verified provider event must complete the payment transaction.
- Make checkout, webhook handling, media confirmation, cleanup, and renewal idempotent.
- Persist money as integer satang and timestamps as UTC.
- Persist template keys plus a versioned snapshot when purchase succeeds.
- Public gift responses exist only for paid, unexpired gifts. Preview always carries a watermark.

## Ownership

- Product rules and decisions belong in this repo.
- Shared Angular, NestJS, PostgreSQL, Git, or Tailwind knowledge belongs in `../ApoRaviz_Workspace_Docs` according to its routing rules.
- Do not duplicate workspace-wide instructions in this skill.
