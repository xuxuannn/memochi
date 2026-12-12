import { describe, it, expect } from 'vitest'
import { budgetPct } from '../src/components/CategoryCard'

describe('budgetPct (ring around the category icon)', () => {
  it('no budget = no ring progress', () => expect(budgetPct({ spentMyr: 500, limitMyr: 0 })).toBeNull())
  it('half the budget = 50, over budget stays at 100', () => {
    expect(budgetPct({ spentMyr: 5000, limitMyr: 10000 })).toBe(50)
    expect(budgetPct({ spentMyr: 15000, limitMyr: 10000 })).toBe(100)
  })
})
