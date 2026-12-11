# plan-compare

Compare every prepaid plan from Jio, Airtel, Vi and BSNL in one place, with a history of price
and benefit changes. Static site built with Astro, served from GitHub Pages.

Unofficial and not affiliated with any operator. Always confirm a plan on the operator's site
before recharging.

## How it works

- `pipeline/` fetches each operator's public plan list, normalises it into one `Plan` shape
  (`src/plans/plan.ts`) and validates it before writing `data/plans.json`.
- The **Fetch plans** workflow runs the pipeline on GitHub and commits the data; the push to
  `main` then deploys the site.
- A failing operator keeps its last good data and fails the run, so you get an email.

## Develop

```sh
pnpm install
pnpm dev            # site at http://localhost:4321/plan-compare/
pnpm fetch:plans    # fetch all operators into data/plans.json (or: pnpm fetch:plans jio)
pnpm test           # normaliser tests against saved real responses
pnpm lint && pnpm check && pnpm knip
```

Node 24 runs the pipeline's TypeScript directly; there is no build step for it.
