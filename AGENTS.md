# Repository instructions

## Commits and branches

- Conventional Commits: `type(scope): description`, imperative, for example
  `fix(table): correct accessible row totals`.
- Never rewrite `staging` or `main`. Rebase your own PR branch freely. In a stack,
  use `gh stack rebase`.

## Pull requests

- Base on `staging`. `main` only receives releases.
- A PR that depends on an open PR goes in a native stack on top of it (`gh stack`).
  When the lower PR merges, GitHub retargets and rebases the rest. If it shows
  "Rebase stack", use that.
- Add `Closes #N` and topic labels.
- Over about 300 changed lines, start with a **Size** block: lines to review, tests,
  generated files to skip, largest files.
- A change users can see needs a **Visual comparison**: before (`staging`) and after
  screenshots at the same desktop viewport and mock data, before on the left, each
  labelled "BEFORE (staging)" or "AFTER (this PR)" in a header bar and under a short
  heading. Add a short H.264 mp4 for any interaction change. Write images as
  `![caption](url)` and videos as a bare URL, each in its own paragraph. Upload them
  as GitHub attachments with `gh pr edit --attach`, never to a branch, and redo them
  after visual changes.

## Issues

- Type, exactly one once triaged: Bug, Feature, Task (no user-visible change,
  including CI and tooling). Set it with `gh issue create --type`.
- Status is the issue's native Status (Backlog, Todo, In progress, In review,
  Done), not project board 8. Backlog until triaged, Todo once triaged, In
  progress as soon as someone (an agent too) starts work, without waiting for a
  PR; assign yourself then. In review while its PR waits for review or merge,
  back to In progress when changes are needed. Dropped work: unassign and set
  Todo. `gh issue edit` can't set Status; use
  (Todo `IS_kgAD`, In progress `IS_kgAE`, In review `IS_kgAI`; others in
  `repository.planningStatuses`):

  ```sh
  gh api graphql -f query='mutation($i:ID!,$s:ID!){setIssueStatus(input:{issueId:$i,statusId:$s}){issue{number}}}' \
    -f i="$(gh issue view N --json id -q .id)" -f s=IS_kgAE
  ```

- Priority: `urgent` (client-reported urgent work), `deferred`. The owner adds
  `next` to Backlog issues to pick what gets worked on; the batch workflow
  removes it when it triages them into Todo. Leave `next` to those two.
- Blocked by another issue: add a "blocked by" link. Waiting on something outside
  the repo: `blocked`. Waiting for the client: `needs-client`.
- Topic, optional: `ui-ux`, `ci-cd`, `security`, `sentry`, `docs`, `DB`.
- Origin, on issues only: `client`, `project-supervisor`, `legacy`, `human` (written
  by a person). Agents add no origin label; `ai` is only on old issues.

Triaging means writing the missing evidence, scope and acceptance criteria, setting
type and topics, and moving the issue to Todo. The triage comment also records
`DB impact: none / possible / confirmed` and `Migration: no / unknown / yes` with
evidence. Add `DB` when the impact is possible or confirmed; ordinary reads and
writes of existing records don't count.

## Scope

- Make the smallest change that works: no wrappers, adapters, helper layers or
  hand-maintained maps, and no reshuffling of unrelated code.
- If the fix for a small bug passes about 150 lines, stop and report.
- Fix a problem outside the PR's goal only when it is small and in the same code.
  Otherwise report it with repro steps; skip nits.
- Cap junk input with a simple, generous limit (for example points ≤ 1,000). Bugs
  that need unrealistic input or calling the API outside the app are out of scope.
- Never hand-edit generated code (Orval output, OpenAPI JSON); regenerate it.
- Bypass the 7-day package release age only with
  `bun install --minimum-release-age=0`; never add excludes.

## Frontend

- Code used by one route stays next to it in a `-` prefixed folder. Code used by
  several routes goes in `frontend/src/features/<feature>/`. TanStack adapters and
  helpers go in `frontend/src/integrations/tanstack/<library>/`.
- `shared` and `common` directories are legacy: add nothing to them and create no
  new generic directory. Don't prefix components with `App`.
- When the existing design is not idiomatic TanStack, report it; don't extend it.

## Comments and copy

- No comments in code, configs or CSS unless something is truly non-obvious; at most
  one short line in tests. Keep CI and release scripts simple and flat.
- UI copy is plain Polish for non-technical office staff: no "database", "value" or
  "format" jargon. Issues, PRs and commits are in English.
- No em dashes (—) in UI copy, messages or PR text.

## Tests

- Add a test only for a bug that would recur or fail silently: state logic, races,
  data handling, build config. Fix rounds adjust existing tests, not add more.
- Prefer one unit test on shared logic over several browser tests.
- Assert behaviour and state (roles, accessible names, `aria-invalid`, sent
  requests), not wording. If a message must be checked, build it with the app's own
  message function. When copy changes, search the tests for the old text.

## Verifying UI changes

- Desktop first, around 1380×900. Mobile-only findings are out of scope unless asked.
- Verify drag, hover and focus fixes with real mouse and keyboard input in Firefox
  and Chromium, headless, and measure what the user sees (sizes, positions,
  overflow), not only scripted events.

## Sentry and personal data

- Production Sentry holds real users' personal data. Use it only to understand a
  bug; never copy it into issues, PRs, commits, test data or screenshots. Refer to
  records by ID and reproduce with synthetic data.
- Never create Sentry alert rules or anything else that sends email, and don't send
  test events meant to trigger notifications.
