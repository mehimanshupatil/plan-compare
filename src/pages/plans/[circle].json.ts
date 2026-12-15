// /plans/<circle>.json: one circle's plans, fetched by the plan list when a circle is picked.
import type { APIRoute, GetStaticPaths } from 'astro'
import { plansFor } from '../../plans/circle-plans.ts'
import { CIRCLES, Circle } from '../../plans/circles.ts'
import { loadHistory } from '../../plans/history-data.ts'
import { loadPlanData } from '../../plans/plan-data.ts'

export const getStaticPaths = (() =>
  CIRCLES.map((c) => ({ params: { circle: c.key } }))) satisfies GetStaticPaths

export const GET: APIRoute = ({ params }) =>
  Response.json(plansFor(loadPlanData(), Circle.parse(params.circle), loadHistory()))
