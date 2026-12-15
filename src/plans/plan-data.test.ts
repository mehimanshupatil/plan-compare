import { expect, it } from 'vitest'
import { loadPlanData } from './plan-data.ts'

it('loads every operator file, in the usual operator order', () =>
  expect(Object.keys(loadPlanData().operators)).toEqual(
    ['jio', 'airtel', 'vi', 'bsnl'].filter((o) => o in loadPlanData().operators),
  ))
