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
  only its plans and history are committed from there.
- Plans are fetched circle by circle on the 1st and 16th. The workflow runs daily at 06:00 IST
  and retries only circles whose fetch failed (on most days, nothing). A failing circle keeps its
  last good data and fails the run, naming it, so you get an email.
- The site works out freshness in the visitor's browser from each circle's last fetch: prices are
  marked "may be out of date" once a scheduled fetch is missed, and hidden a week after that.
- Each fetch is compared with the circle's previous one, and what changed is appended to
  `data/history/<operator>.json`. A plan is matched by its id, then by everything it gives except
  the price (Airtel, Vi and BSNL have no plan ids, so theirs change with the price); anything else
  is removed + added. Rewording isn't a change. One event covers every circle the change was seen
  in, with the previous fetch's date, so `/changes/` says "changed between <date> and <date>". A
  circle's first fetch records nothing. `/changes.xml` is the same as an RSS feed.
- Every plan has a static page, `/<operator>/<price>-<data>-<validity>-<id fingerprint>/`, with
  its circles, price history and recharge link; `/<operator>/` lists them. A plan is followed through
  its changes, so its earlier URLs redirect to the current one, and a removed plan keeps its page
  with a "discontinued" banner (`src/plans/plan-pages.ts`).
- Each circle's file carries its plans' recent changes and the plans it no longer sells. The list
  badges a plan "New" or "₹299 → ₹349" for 30 days after the change was found (worked out in the
  browser, like freshness), and "Removed plans" in the filters brings back removed plans.
- Up to 3 plans can be picked to compare side by side; the picks and the open comparison live in
  the URL, so a comparison can be shared.

## Develop

```sh
pnpm install
pnpm dev            # site at http://localhost:4321/
pnpm fetch:plans    # fetch due circles of Jio, Airtel and Vi (--all: every circle; or name one: vi)
pnpm test           # unit tests; normalisers run against saved real responses
pnpm build && pnpm e2e   # Playwright on a phone and a desktop viewport
pnpm lint && pnpm check && pnpm knip
```

Node 24 runs the pipeline's TypeScript directly; there is no build step for it.

## BSNL from a Mac

`pnpm fetch:bsnl` fetches the BSNL circles that are due (every circle and tab on the 1st and
16th, about 3 minutes; on other days only circles that failed; `--all` for everything), validates
them and writes `data/plans/bsnl.json` and `data/history/bsnl.json`. On `main` it then commits
only those files, pulls with rebase and pushes, which deploys the site. A circle that fails keeps
its last good data and fails the job; the rebase conflicting stops it before pushing; on any other
branch it only writes the files. Add `--no-push` to commit without pushing.

To run it daily at 10:00 (a sleeping Mac runs it on the next wake):

```sh
pnpm bsnl:schedule install     # adds ~/Library/LaunchAgents/plan-compare.fetch-bsnl.plist
pnpm bsnl:schedule uninstall   # removes it
pnpm bsnl:schedule print       # shows the plist without installing
```

It runs in a login shell from this folder, so keep the clone on `main` with git able to push
without a prompt. Output goes to `~/Library/Logs/plan-compare.fetch-bsnl.log`.
