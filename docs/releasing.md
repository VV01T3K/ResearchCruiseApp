# Releasing

Production runs the images built from `vX.Y.Z` tags. The version lives only in that tag; no file in
the repository stores it, so releases never commit to `main`.

`main` always points at the latest release and stays an ancestor of `staging`. Never merge pull
requests into `main`.

## Versions

[`.github/scripts/version.sh`](../.github/scripts/version.sh) computes the version of the checked-out
commit, and the image builds pass it to both applications as `APP_VERSION`:

| Build            | Version                                                               |
| ---------------- | --------------------------------------------------------------------- |
| Release tag      | `3.1.0`                                                               |
| `staging` and PR | `3.1.0-staging.4+a1b2c3d` (last release, commits since it, short SHA) |
| Local            | `0.0.0`                                                               |

The navbar, the Help page (frontend and backend `/version`) and the Sentry releases
(`research-cruise-app-frontend@<version>`, `research-cruise-app-backend@<version>`) show this value.
Release images are tagged `vX.Y.Z`, matching the GitHub Release.

Release notes are generated from the merged pull requests between two tags and published as
[GitHub Releases](https://github.com/voitechy/ResearchCruiseApp/releases). `CHANGELOG.md` is kept only
as history up to 3.0.0.

## Release

A release takes two steps:

1. In **Actions → Release → Run workflow**, keep the branch `staging`, pick the bump (`major`, `minor`
   or `patch`) and the commit (`staging`, or the SHA of a `staging` commit). The run waits for that
   commit's CI, lists the version, its commits and the bump suggested by their Conventional
   Commits in the run summary, and then runs the [full app test](#full-app-test) on the commit.
2. Approve the `production` deployment. The workflow checks the commit again, tags it `vX.Y.Z`,
   fast-forwards `main` to it and publishes the GitHub Release. The tag push runs **Build production
   images**.

The commit must be on `staging`, and the latest CI run of each workflow on that exact commit must
pass, including the frontend, backend and dependency checks, both image builds and the Playwright
tests. A commit that only changes paths the image builds ignore (`docs/`, `*.md`, `.gitignore`)
takes its checks and image builds from its parents, back to the last commit that changed anything
else, but its own Playwright run must pass. A commit whose CI failed or was cancelled cannot be
released, and neither can one from before this release process (without `build-production.yaml`).

If publishing the GitHub Release fails after the push, use **Re-run failed jobs** on the same run and
approve it again. It finds the tag and `main` already in place and only creates the Release.

### Full app test

The **Full app test** workflow builds the real frontend and backend of the commit, starts them with an
empty SQL Server and drives them in a browser through whole scenarios. Its e-mails are written to files,
and it never contacts staging or production. The run summary lists each scenario as passed or failed. A
failed run has the `full-app-test` artifact: `report/index.html` with the video and trace of each failed
scenario, and the app's log.

If the test fails, nothing has been tagged or published. Fix the problem and release the new commit, or
start the release again with **Release without the full app test** ticked. The run summary then says that
the test was skipped, and every other check still applies. Tick it also for a commit from before the test
existed.

When a scenario fails because the app is wrong, don't change what it expects. Report the problem and mark
the scenario with `test.fail(title, { annotation: { type: 'issue', description: '<issue URL>' } }, …)`. The
summary then lists it as a known problem and it does not stop a release. Once the app is fixed, the marked
scenario fails until the mark is removed. A skipped scenario (`test.skip`) fails the run.

The test can also be started by hand on any branch in **Actions → Full app test → Run workflow**, or
locally with `vp run -F frontend test:full`.

## Deploying to production

Deploying is a separate operations step on the production server, outside the release procedure:
set `APP_VERSION=vX.Y.Z` in `docker/.env` and run
`docker compose -f compose.production.yaml --env-file .env up -d` (see
[Deployment](../README.md#deployment) for database migrations).

The upgrade from v2.4.0 also changes the configuration. UG IT follows
[Aktualizacja produkcji z wersji 2.4.0 do 3.2.1](wdrozenie-produkcyjne.md) (in Polish).

## Hotfix

A hotfix ships like any change: a pull request into `staging`, then a `patch` release. If `staging`
has work that is not ready, wait for it or revert it first.

## Repository settings

- The `production` environment requires a reviewer and allows deployments from `staging`.
- The `Release` deploy key (secret `VERSION_RELEASE_DEPLOYMENT_KEY`) is a bypass actor on the `main`
  ruleset, so it can fast-forward `main` and push the tag.
