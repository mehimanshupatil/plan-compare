// /plans/<circle>.json: one circle's plans, fetched by the plan list when a circle is picked.
import type { APIRoute, GetStaticPaths } from 'astro'
import data from '../../../data/plans.json'
import { plansFor } from '../../plans/circle-plans.ts'
import { CIRCLES, Circle } from '../../plans/circles.ts'
import { PlanData } from '../../plans/plan.ts'

export const getStaticPaths = (() =>
  CIRCLES.map((c) => ({ params: { circle: c.key } }))) satisfies GetStaticPaths

export const GET: APIRoute = ({ params }) =>
  Response.json(plansFor(PlanData.parse(data), Circle.parse(params.circle)))
