# plan-compare

Compare every prepaid plan from Jio, Airtel, Vi and BSNL in one place, with a history of price
and benefit changes. Static site built with Astro, served from GitHub Pages.

Unofficial and not affiliated with any operator. Always confirm a plan on the operator's site
before recharging.

## How it works

- `pipeline/` fetches each operator's public plan list, normalises it into one `Plan` shape
  (`src/plans/plan.ts`) and validates it before writing `data/plans/<operator>.json`.
- The **Fetch plans** workflow runs the pipeline on GitHub for Jio, Airtel and Vi and commits
  their files; the push to `main` then deploys the site.
- BSNL can't be reached from GitHub's runners, so it's fetched from the owner's Mac (below) and
  only `data/plans/bsnl.json` is committed from there.
- A failing operator keeps its last good data and fails the run, so you get an email.

## Develop

```sh
pnpm install
pnpm dev            # site at http://localhost:4321/plan-compare/
pnpm fetch:plans    # fetch Jio, Airtel and Vi into data/plans/ (or: pnpm fetch:plans vi)
pnpm test           # normaliser tests against saved real responses
pnpm lint && pnpm check && pnpm knip
```

Node 24 runs the pipeline's TypeScript directly; there is no build step for it.

## BSNL from a Mac

`pnpm fetch:bsnl` fetches every BSNL circle and tab (about 3 minutes), validates the plans and
writes `data/plans/bsnl.json`. On `main` it then commits only that file, pulls with rebase and
pushes, which deploys the site. It stops without committing if any plan is invalid, without
pushing if the rebase conflicts, and only writes the file on any other branch. Add `--no-push` to
commit without pushing.

To run it on the 1st and 16th at 10:00 (a sleeping Mac runs it on the next wake):

```sh
pnpm bsnl:schedule install     # adds ~/Library/LaunchAgents/plan-compare.fetch-bsnl.plist
pnpm bsnl:schedule uninstall   # removes it
pnpm bsnl:schedule print       # shows the plist without installing
```

It runs in a login shell from this folder, so keep the clone on `main` with git able to push
without a prompt. Output goes to `~/Library/Logs/plan-compare.fetch-bsnl.log`.
