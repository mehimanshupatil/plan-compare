import { expect, it } from 'vitest'
import { plan } from '../src/plans/plan.fixture.ts'
import { mergeCircles } from './merge.ts'

it('unions circles and categories of the same plan', () => {
  const a = plan({ id: 'airtel:1', circles: ['dl'], categories: ['Data'] })
  const b = plan({ id: 'airtel:1', circles: ['mum'], categories: ['Popular'] })
  expect(mergeCircles([[a], [b]])).toEqual([
    { ...a, circles: ['dl', 'mum'], categories: ['Data', 'Popular'] },
  ])
})

it('leaves its input alone', () => {
  const a = plan({ id: 'airtel:1', circles: ['dl'] })
  mergeCircles([[a], [plan({ id: 'airtel:1', circles: ['mum'] })]])
  expect(a.circles).toEqual(['dl'])
})
