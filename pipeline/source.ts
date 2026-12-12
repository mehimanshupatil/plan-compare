import type { Plan, Scope } from '../src/plans/plan.ts'

/** One fetch: the circles it covers (usually one) and how to get their plans. */
export type ScopeFetch = { covers: [Scope, ...Scope[]]; fetch: () => Promise<Plan[]> }
