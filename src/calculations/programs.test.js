import { describe, expect, it } from 'vitest'
import { BANK_PRODUCTS } from '@/data/catalog'
import { comparePrimaryPrograms, compareTakeoverPrograms, evaluateTakeoverProduct, isStale, primaryAffordability, takeoverBaseline } from './programs'

const asOf = '2026-09-28'
const primaryInput = {
  loanAmount: 450_000_000,
  tenorMonths: 240,
  propertyPrice: 500_000_000,
  propertyType: 'landed_house',
  occupation: 'private_employee',
  birthDate: '1996-04-12',
  monthlyIncome: 15_000_000,
  existingDebt: 1_500_000,
}

describe('primary compare', () => {
  it('returns every matching product, one recommendation, and capacity from the 35% policy', () => {
    const r = comparePrimaryPrograms({ products: BANK_PRODUCTS, input: primaryInput, asOf })
    expect(r.items.length).toBe(2) // XYZ requires 15% DP (LTV 85%) → excluded at 90% LTV
    expect(r.excluded.map((x) => x.bank.name)).toEqual(['Bank XYZ'])
    expect(r.capacity.remainingCapacity).toBe(3_750_000)
    // The fixed installment fits, but the estimated floating one after it does not: no recommendation.
    expect(r.items.some((x) => x.withinCapacity && x.paymentAfterFixed > 3_750_000)).toBe(true)
    expect(r.items.filter((x) => x.recommended)).toHaveLength(0)
    expect(JSON.stringify(r)).not.toMatch(/secondary/i)
    const roomier = comparePrimaryPrograms({ products: BANK_PRODUCTS, input: { ...primaryInput, monthlyIncome: 20_000_000 }, asOf })
    expect(roomier.items.filter((x) => x.recommended)).toHaveLength(1)
  })
  it('programs over capacity stay visible with a warning flag', () => {
    const r = comparePrimaryPrograms({ products: BANK_PRODUCTS, input: { ...primaryInput, monthlyIncome: 9_000_000 }, asOf })
    expect(r.items.length).toBeGreaterThan(0)
    expect(r.items.some((x) => !x.withinCapacity)).toBe(true)
    expect(r.items.filter((x) => x.recommended && !x.withinCapacity)).toHaveLength(0)
  })
  it('income below every minimum gives a no-match result with reasons', () => {
    const r = comparePrimaryPrograms({ products: BANK_PRODUCTS, input: { ...primaryInput, monthlyIncome: 3_000_000 }, asOf })
    expect(r.items).toHaveLength(0)
    expect(r.excluded.every((x) => x.reasons.includes('Penghasilan di bawah minimum program'))).toBe(true)
  })
  it('a job typed under "Lainnya" matches a job the admin typed, ignoring case', () => {
    const r = comparePrimaryPrograms({ products: BANK_PRODUCTS, input: { ...primaryInput, occupation: ' profesional ' }, asOf })
    expect(r.items.map((x) => x.bank.name)).toEqual(['Bank DEF']) // DEF accepts "Profesional"; ABC does not
    expect(r.excluded.find((x) => x.bank.name === 'Bank ABC').reasons).toContain('Jenis pekerjaan belum didukung program')
  })
  it('stale product data never gets the recommendation label', () => {
    const stale = BANK_PRODUCTS.map((p) => (p.id === 'bpr_abc_primary_fix5_v4' ? { ...p, lastVerifiedAt: '2026-07-01' } : p))
    const r = comparePrimaryPrograms({ products: stale, input: primaryInput, asOf, sort: 'cicilan' })
    const abc = r.items.find((x) => x.bank.name === 'Bank ABC')
    expect(abc.stale).toBe(true)
    expect(abc.recommended).toBe(false)
  })
})

describe('primary affordability (milestone 1)', () => {
  const afford = (input) => primaryAffordability({ products: BANK_PRODUCTS, input: { ...primaryInput, ...input }, asOf })
  it('sample profile opens every primary program and picks the largest loan', () => {
    const r = afford({})
    expect(r.capacity.remainingCapacity).toBe(3_750_000)
    expect(r.openCount).toBe(3)
    // Sized so the higher installment (the estimated floating one) fits the 3,75 jt capacity, not the promo rate alone.
    expect(r.best).toMatchObject({ principal: 429_555_183, tenorMonths: 360, fixedRateBps: 550, maxLtvBps: 9000, ltvAssumed: false })
    expect(r.best.priceMax).toBe(Math.floor((429_555_183 * 10_000) / 9000))
  })
  it('age caps the tenor at the maturity limit', () => {
    const r = afford({ birthDate: '1976-04-12' }) // 50 → 10–15 years left
    expect(r.openCount).toBe(3)
    expect(r.best.tenorMonths).toBe(180)
    expect(r.best.principal).toBeLessThan(afford({}).best.principal)
  })
  it('other debts over the 35% limit leave no loan room', () => {
    const r = afford({ existingDebt: 6_000_000 })
    expect(r.capacity.remainingCapacity).toBeLessThan(0)
    expect(r.openCount).toBe(3)
    expect(r.best).toBeNull()
  })
  it('income below every minimum opens nothing', () => {
    const r = afford({ monthlyIncome: 3_000_000, existingDebt: 0 })
    expect(r.openCount).toBe(0)
    expect(r.best).toBeNull()
  })
})

describe('take over / top-up', () => {
  const baseline = takeoverBaseline({
    outstanding: 421_500_000,
    rateBps: 1050,
    rateType: 'floating',
    remainingMonths: 181,
    currentPayment: 5_000_000,
    penaltyBps: null,
    dueDay: 12,
    asOf,
  })
  const input = { mode: 'takeover', goal: 'lower_payment', tenorMonths: 180, propertyValue: 750_000_000, monthlyIncome: 15_000_000, otherDebt: 1_500_000, requestedTopup: 0 }

  it('baseline uses the recorded payment and estimated exit costs', () => {
    expect(baseline.payments).toHaveLength(181)
    expect(baseline.exit).toMatchObject({ penalty: 8_430_000, penaltyEstimated: true, admin: 1_000_000 })
    expect(isStale(BANK_PRODUCTS.find((p) => p.bank.id === 'bnk_ghi'), asOf)).toBe(true)
  })
  it('take over keeps principal = outstanding and reports break-even from cash flow', () => {
    const r = compareTakeoverPrograms({ products: BANK_PRODUCTS, baseline, input, asOf })
    expect(r.items).toHaveLength(3)
    r.items.forEach((x) => expect(x.principal).toBe(421_500_000))
    const best = r.items.find((x) => x.recommended)
    expect(best.stale).toBe(false)
    expect(best.monthlyDiff).toBeGreaterThan(0)
    expect(best.breakEven.status).toBe('reached')
  })
  it('a fixed period already over: the baseline is the estimated floating installment, not the old fixed one', () => {
    // 4.533.784: closed-form annuity of 400 jt at 12% over 215 months.
    const lapsed = takeoverBaseline({ outstanding: 400_000_000, rateBps: 550, rateType: 'fixed', fixedUntil: '2026-09-01', floatingRateBps: 1200, remainingMonths: 215, currentPayment: 2_751_549, penaltyBps: null, dueDay: 28, asOf: '2026-10-13' })
    expect(lapsed).toMatchObject({ rateBps: 1200, rateType: 'floating', currentPayment: 4_533_784, fixedMonthsLeft: null })
    expect(lapsed.payments[0]).toBe(4_533_784)
  })
  it('no monthly benefit → no positive break-even', () => {
    const cheap = takeoverBaseline({ ...baseline, outstanding: 421_500_000, rateBps: 500, rateType: 'floating', remainingMonths: 181, currentPayment: 3_400_000, penaltyBps: 0, dueDay: 12, asOf })
    const product = BANK_PRODUCTS.find((p) => p.id === 'bpr_ghi_takeover_fix10_v1')
    const r = evaluateTakeoverProduct({ product, baseline: cheap, input, asOf })
    expect(r.monthlyDiff).toBeLessThanOrEqual(0)
    expect(r.breakEven.month).toBeNull()
  })
  it('top-up funds the payoff + request within LTV and reports the gap honestly', () => {
    const topupInput = { ...input, mode: 'topup', requestedTopup: 100_000_000, purpose: 'renovation', tenorMonths: 240 }
    const r = compareTakeoverPrograms({ products: BANK_PRODUCTS, baseline, input: topupInput, asOf })
    const xyz = r.items.find((x) => x.bank.id === 'bnk_xyz')
    expect(xyz.principal).toBeGreaterThan(421_500_000)
    expect(xyz.topup.withinLtv).toBe(true)
    expect(xyz.topup.netTopup).toBeGreaterThanOrEqual(100_000_000)
    const ghi = r.items.find((x) => x.bank.id === 'bnk_ghi') // 70% LTV cap → cannot fund everything
    expect(ghi.topup.fundingGap).toBeGreaterThan(0)
    const def = r.items.find((x) => x.bank.id === 'bnk_def')
    expect(compareTakeoverPrograms({ products: BANK_PRODUCTS, baseline, input: { ...topupInput, purpose: 'business' }, asOf }).items.find((x) => x.bank.id === 'bnk_def').eligibility).toBe('not_eligible')
    expect(def.purposeOk).toBe(true)
  })
  it('top-up compares only products marked Take Over + Top-up', () => {
    const takeoverOnly = BANK_PRODUCTS.map((p) => (p.bank.id === 'bnk_xyz' && p.productTypes.includes('topup') ? { ...p, productTypes: ['takeover'] } : p))
    const ids = (mode) => compareTakeoverPrograms({ products: takeoverOnly, baseline, input: { ...input, mode, requestedTopup: 100_000_000, purpose: 'renovation' }, asOf }).items.map((x) => x.bank.id)
    expect(ids('takeover')).toContain('bnk_xyz')
    expect(ids('topup')).not.toContain('bnk_xyz')
  })
  it('a Take Over product with no top-up purposes recorded accepts none instead of crashing', () => {
    const product = BANK_PRODUCTS.find((p) => p.bank.id === 'bnk_xyz' && p.productTypes.includes('takeover'))
    const { purposes: _none, ...eligibility } = product.eligibility
    const r = evaluateTakeoverProduct({ product: { ...product, eligibility }, baseline, input: { ...input, mode: 'topup', requestedTopup: 100_000_000, purpose: 'renovation', tenorMonths: 240 }, asOf })
    expect(r.purposeOk).toBe(false)
    expect(r.eligibility).toBe('not_eligible')
  })
})

// Imported catalog rows leave unpublished terms null: never read as 0, never a reason to rule a program out.
describe('terms a bank has not published', () => {
  const byId = (id) => BANK_PRODUCTS.find((p) => p.id === id)
  const fixedOnly = (p) => p.ratePeriods.filter((r) => r.type === 'fixed')
  const abc = byId('bpr_abc_primary_fix5_v4')
  const primary = {
    ...abc,
    ratePeriods: fixedOnly(abc),
    fees: { provisionBps: 100, admin: null, adminBps: 50, adminMin: 500_000, adminMax: 2_000_000 },
    eligibility: { maximumDtiBps: null, maximumLtvBps: null, maximumTenorMonths: 360, minimumTenorMonths: 120 },
  }
  it('primary: a needs-review match with market floating, admin as a share of the loan and the minimum tenor', () => {
    const r = comparePrimaryPrograms({ products: [primary], input: primaryInput, asOf })
    expect(r.items).toHaveLength(1)
    expect(r.items[0]).toMatchObject({ eligibility: 'needs_review', maxDtiBps: null, floatingRateBps: 1300, floatingEstimated: true, recommended: false })
    expect(r.items[0].fees.admin).toBe(2_000_000) // 0,5% × 450 jt = 2,25 jt, capped at the 2 jt maximum
    const short = comparePrimaryPrograms({ products: [primary], input: { ...primaryInput, tenorMonths: 60 }, asOf })
    expect(short.excluded[0].reasons).toContain('Tenor minimal program 120 bulan')
  })
  it('primary affordability prices the home against the 70% reference', () => {
    const r = primaryAffordability({ products: [primary], input: primaryInput, asOf })
    expect(r.openCount).toBe(1)
    expect(r.best).toMatchObject({ maxLtvBps: 7000, ltvAssumed: true })
    expect(r.best.priceMax).toBe(Math.floor((r.best.principal * 10_000) / 7000))
  })
  it('top-up: sized on the 70% reference with market third-party fees, flagged for the bank to confirm', () => {
    const xyz = byId('bpr_xyz_takeover_fix5_v3')
    const product = { ...xyz, ratePeriods: fixedOnly(xyz), fees: { provisionBps: 100, admin: null, adminBps: 100 }, eligibility: { ...xyz.eligibility, maximumDtiBps: null, maximumLtvBps: null } }
    const baseline = takeoverBaseline({ outstanding: 421_500_000, rateBps: 1050, rateType: 'floating', remainingMonths: 181, currentPayment: 5_000_000, penaltyBps: null, dueDay: 12, asOf })
    const input = { mode: 'topup', goal: 'lower_payment', tenorMonths: 240, propertyValue: 750_000_000, monthlyIncome: 15_000_000, otherDebt: 1_500_000, requestedTopup: 50_000_000, purpose: 'renovation' }
    const r = evaluateTakeoverProduct({ product, baseline, input, asOf })
    expect(r).toMatchObject({ eligibility: 'needs_review', ltvAssumed: true, maxLtvBps: 7000, maxPlafon: 525_000_000, floatingRateBps: 1300 })
    expect(r.principal).toBeLessThanOrEqual(525_000_000)
    expect(r.reasons.join(' ')).toMatch(/Batas LTV Bank XYZ belum diumumkan/)
    const cost = (code) => r.costs.find((c) => c.code === code).amount
    expect(cost('admin')).toBe(Math.round(r.principal / 100))
    expect(cost('appraisal')).toBe(1_500_000)
    expect(cost('notary')).toBe(Math.round(r.principal / 100))
    expect(cost('insurance')).toBeGreaterThan(0)
  })
})
