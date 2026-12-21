// Rule-based bank-product matching and simulation (PRD §9.8, §15; doc 03 §13–14).
// Pure: callers pass `asOf`. Used by the mock adapter (compare/simulation) and by sliders (realtime detail).
import { CAPACITY_RATIO_BPS, MARKET_ESTIMATE, OLD_BANK_POLICY, REFERENCE_LTV_BPS, STALE_AFTER_DAYS } from '@/data/lendingPolicy'
import { addMonths, daysUntil, nextDueDate, parseIsoDate } from './dates'
import {
  calculateAnnuityPayment,
  calculateOutstanding,
  calculatePaymentCapacity,
  calculateTakeoverScenario,
  calculateTopupScenario,
  generateAmortizationSchedule,
} from './finance'

export const isStale = (product, asOf) => daysUntil({ fromDate: product.lastVerifiedAt, targetDate: asOf }) > STALE_AFTER_DAYS
export const isAvailable = (product, asOf) => product.status === 'published' && product.effectiveFrom <= asOf && asOf <= product.effectiveUntil

export function ageOn(birthDate, date) {
  const b = parseIsoDate(birthDate)
  const d = parseIsoDate(date)
  if (!b || !d) return null
  return d.year - b.year - (d.month < b.month || (d.month === b.month && d.day < b.day) ? 1 : 0)
}

// Terms a bank may leave unpublished (null or absent): never read as 0, never a reason to drop a program.
const known = (v) => v != null

// A fixed amount, or a share of the plafon kept between a minimum and a maximum (e.g. 0,1%, min Rp500 rb).
export function adminFee(fees, principal) {
  if (!known(fees.adminBps)) return fees.admin ?? 0
  const fee = Math.round((principal * fees.adminBps) / 10_000)
  return Math.min(Math.max(fee, fees.adminMin ?? 0), fees.adminMax ?? Infinity)
}

// The bank's published minimum tenor (e.g. a promo rate only on loans of 3 years or more), as on the website.
const belowMinimumTenor = (product, tenorMonths) => tenorMonths < (product.eligibility.minimumTenorMonths ?? 0)
const minimumTenorReason = (product) => `Tenor minimal program ${product.eligibility.minimumTenorMonths} bulan`

// Without a published floating rate the market estimate runs after the fixed period (`floatingEstimated`).
export function productRatePeriods(product, termMonths) {
  const fixed = product.ratePeriods.find((p) => p.type === 'fixed')
  const published = product.ratePeriods.find((p) => p.type === 'floating' && known(p.rateBps))
  const floatingRateBps = published?.rateBps ?? MARKET_ESTIMATE.floatingRateBps
  const fixedMonths = Math.min(fixed.durationMonths, termMonths)
  const periods = [{ startMonth: 0, endMonth: fixedMonths - 1, annualRateBps: fixed.rateBps, rateType: 'fixed', estimated: false }]
  if (fixedMonths < termMonths) {
    periods.push({ startMonth: fixedMonths, endMonth: termMonths - 1, annualRateBps: floatingRateBps, rateType: 'floating', estimated: true })
  }
  return { periods, fixedMonths, fixedRateBps: fixed.rateBps, floatingRateBps, floatingEstimated: !published }
}

export function simulateLoan({ product, principal, termMonths }) {
  const { periods, fixedMonths, fixedRateBps, floatingRateBps, floatingEstimated } = productRatePeriods(product, termMonths)
  const schedule = generateAmortizationSchedule({ principal, termMonths, ratePeriods: periods })
  return {
    payment: schedule.rows[0].payment,
    paymentAfterFixed: fixedMonths < termMonths ? schedule.rows[fixedMonths].payment : null,
    payments: schedule.rows.map((r) => r.payment),
    fixedMonths,
    fixedRateBps,
    floatingRateBps,
    floatingEstimated,
    totalPayment: schedule.totals.payment,
    totalInterest: schedule.totals.interest,
  }
}

const RANK = { estimated_eligible: 0, needs_review: 1, not_eligible: 2 }

// An unpublished DTI limit cannot confirm eligibility: the bank checks it (needs_review).
function eligibilityFromDti(dtiRatio, maxDtiBps) {
  if (dtiRatio === null || !known(maxDtiBps)) return 'needs_review'
  const max = maxDtiBps / 10_000
  if (dtiRatio <= max) return 'estimated_eligible'
  return dtiRatio <= max + 0.05 ? 'needs_review' : 'not_eligible'
}

export function evaluatePrimaryProduct({ product, input, asOf }) {
  const e = product.eligibility
  const excluded = []
  if (input.monthlyIncome > 0 && known(e.minimumIncome) && input.monthlyIncome < e.minimumIncome) excluded.push('Penghasilan di bawah minimum program')
  // Jobs typed under "Lainnya" (user) and "Tambah manual" (admin) match ignoring case and spaces around.
  // No list recorded = the bank published no job rule.
  const job = String(input.occupation ?? '').trim().toLowerCase()
  if (job && e.occupations?.length && !e.occupations.some((o) => o.toLowerCase() === job)) excluded.push('Jenis pekerjaan belum didukung program')
  if (input.propertyType && e.propertyTypes?.length && !e.propertyTypes.includes(input.propertyType)) excluded.push('Jenis properti belum didukung program')
  if (known(e.maximumLtvBps) && input.loanAmount / input.propertyPrice > e.maximumLtvBps / 10_000) excluded.push('Uang muka di bawah batas minimum program')
  if (input.tenorMonths > e.maximumTenorMonths) excluded.push('Tenor melebihi batas program')
  if (belowMinimumTenor(product, input.tenorMonths)) excluded.push(minimumTenorReason(product))
  const age = input.birthDate ? ageOn(input.birthDate, asOf) : null
  if (age !== null && ((known(e.minimumAge) && age < e.minimumAge) || (known(e.maximumAgeAtMaturity) && age + input.tenorMonths / 12 > e.maximumAgeAtMaturity))) {
    excluded.push('Usia saat pengajuan atau saat lunas di luar batas program')
  }
  const sim = simulateLoan({ product, principal: input.loanAmount, termMonths: input.tenorMonths })
  const provision = Math.round((input.loanAmount * product.fees.provisionBps) / 10_000)
  const admin = adminFee(product.fees, input.loanAmount)
  const fees = { provision, admin, total: provision + admin }
  const dtiRatio = input.monthlyIncome > 0 ? (sim.payment + input.existingDebt) / input.monthlyIncome : null
  return {
    productId: product.id,
    productVersion: product.version,
    product,
    bank: product.bank,
    name: product.name,
    lastVerifiedAt: product.lastVerifiedAt,
    stale: isStale(product, asOf),
    excluded,
    ...sim,
    payments: undefined,
    fees,
    totalCost: sim.totalPayment + fees.total,
    dtiRatio,
    maxDtiBps: product.eligibility.maximumDtiBps,
    eligibility: eligibilityFromDti(dtiRatio, product.eligibility.maximumDtiBps),
  }
}

export const PRIMARY_SORTS = {
  total: { label: 'Total pembayaran terendah', compare: (a, b) => a.totalCost - b.totalCost },
  cicilan: { label: 'Cicilan terendah', compare: (a, b) => a.payment - b.payment },
  biaya: { label: 'Biaya awal terendah', compare: (a, b) => a.fees.total - b.fees.total },
  fixed: { label: 'Fixed terlama', compare: (a, b) => b.fixedMonths - a.fixedMonths || a.totalCost - b.totalCost },
}

export function comparePrimaryPrograms({ products, input, asOf, sort = 'total', ratioBps = CAPACITY_RATIO_BPS }) {
  const capacity = input.monthlyIncome > 0 ? calculatePaymentCapacity({ monthlyIncome: input.monthlyIncome, existingDebt: input.existingDebt, ratioBps }) : null
  const evaluated = products
    .filter((p) => p.productTypes.includes('primary') && isAvailable(p, asOf))
    .map((product) => evaluatePrimaryProduct({ product, input, asOf }))
  const items = evaluated
    .filter((x) => !x.excluded.length)
    .map((x) => ({ ...x, withinCapacity: capacity ? x.payment <= capacity.remainingCapacity : null }))
    .sort(PRIMARY_SORTS[sort].compare)
  // Recommended only when the installment after the fixed period (often an estimate) also fits.
  const recommended = items.find((x) => x.eligibility === 'estimated_eligible' && x.withinCapacity && (x.paymentAfterFixed ?? 0) <= capacity.remainingCapacity && !x.stale)
  return {
    asOf,
    sort,
    capacity,
    items: items.map((x) => ({ ...x, recommended: x === recommended })),
    excluded: evaluated.filter((x) => x.excluded.length).map((x) => ({ productId: x.productId, bank: x.bank, name: x.name, reasons: x.excluded })),
  }
}

// What the profile alone can borrow, before a property is picked (Primary wizard milestone 1).
// Property type and LTV are unknown yet, so only income, occupation, age and tenor open a program.
export function primaryAffordability({ products, input, asOf, ratioBps = CAPACITY_RATIO_BPS }) {
  const capacity = calculatePaymentCapacity({ monthlyIncome: input.monthlyIncome, existingDebt: input.existingDebt, ratioBps })
  const age = input.birthDate ? ageOn(input.birthDate, asOf) : null
  const open = products
    .filter((p) => p.productTypes.includes('primary') && isAvailable(p, asOf))
    .map((product) => {
      const e = product.eligibility
      const tenorMonths = age === null || !known(e.maximumAgeAtMaturity) ? e.maximumTenorMonths : Math.min(e.maximumTenorMonths, (e.maximumAgeAtMaturity - age) * 12)
      const ok =
        (!known(e.minimumIncome) || input.monthlyIncome >= e.minimumIncome) &&
        (!input.occupation || !e.occupations?.length || e.occupations.includes(input.occupation)) &&
        (age === null || !known(e.minimumAge) || age >= e.minimumAge) &&
        tenorMonths >= 12 &&
        !belowMinimumTenor(product, tenorMonths)
      return ok && { product, tenorMonths }
    })
    .filter(Boolean)
  let best = null
  if (capacity.remainingCapacity > 0) {
    for (const { product, tenorMonths } of open) {
      const fixedRateBps = product.ratePeriods.find((p) => p.type === 'fixed').rateBps
      // Both phases within capacity: a 1-year promo rate never sizes a 20-year loan. Installments scale with the
      // principal, so size one unit loan and scale it to the capacity.
      const unit = 1_000_000_000
      const sim = simulateLoan({ product, principal: unit, termMonths: tenorMonths })
      const principal = Math.floor((capacity.remainingCapacity * unit) / Math.max(sim.payment, sim.paymentAfterFixed ?? 0))
      if (principal > (best?.principal ?? 0)) {
        const maxLtvBps = product.eligibility.maximumLtvBps
        // No published LTV: the price reads against the conservative reference, as the Properti step does.
        const ltvBps = maxLtvBps ?? REFERENCE_LTV_BPS
        best = { principal, priceMax: Math.floor((principal * 10_000) / ltvBps), tenorMonths, fixedRateBps, maxLtvBps: ltvBps, ltvAssumed: !known(maxLtvBps) }
      }
    }
  }
  return { capacity, openCount: open.length, best }
}

// ---------- Take Over + Top-up ----------

// What staying costs: the recorded payment until fixed ends, then an estimated floating annuity.
export function takeoverBaseline({ outstanding, rateBps, rateType, fixedUntil, floatingRateBps, remainingMonths, currentPayment, penaltyBps, dueDay, asOf }) {
  const firstDue = nextDueDate({ today: asOf, dueDay })
  let fixedMonths = remainingMonths
  if (rateType === 'fixed' && fixedUntil && floatingRateBps) {
    fixedMonths = 0
    while (fixedMonths < remainingMonths && addMonths(firstDue, fixedMonths, dueDay) <= fixedUntil) fixedMonths++
  }
  const payments = Array(fixedMonths).fill(currentPayment)
  if (fixedMonths < remainingMonths) {
    const { outstanding: balance } = calculateOutstanding({
      originalPrincipal: outstanding,
      annualRateBps: rateBps,
      originalTermMonths: remainingMonths,
      paidMonths: fixedMonths,
      contractualPayment: currentPayment,
    })
    const next = balance > 0 ? calculateAnnuityPayment({ principal: balance, annualRateBps: floatingRateBps, termMonths: remainingMonths - fixedMonths }).payment : 0
    payments.push(...Array(remainingMonths - fixedMonths).fill(next))
  }
  const penaltyEstimated = penaltyBps == null
  const appliedPenaltyBps = penaltyEstimated ? OLD_BANK_POLICY.penaltyBps : penaltyBps
  const penalty = Math.round((outstanding * appliedPenaltyBps) / 10_000)
  const totalPayment = payments.reduce((s, p) => s + p, 0)
  // Fixed already over at the first due date: what is paid now is the (estimated) floating installment.
  const lapsed = rateType === 'fixed' && fixedMonths === 0 && remainingMonths > 0
  return {
    outstanding,
    rateBps: lapsed ? floatingRateBps : rateBps,
    rateType: lapsed ? 'floating' : rateType,
    remainingMonths,
    currentPayment: lapsed ? payments[0] : currentPayment,
    payments,
    fixedMonthsLeft: !lapsed && rateType === 'fixed' && fixedMonths < remainingMonths ? fixedMonths : null,
    exit: {
      penaltyBps: appliedPenaltyBps,
      penalty,
      penaltyEstimated,
      admin: OLD_BANK_POLICY.admin,
      total: penalty + OLD_BANK_POLICY.admin,
    },
    totalPayment,
    totalInterest: Math.max(0, totalPayment - outstanding),
    payoffDate: addMonths(firstDue, remainingMonths - 1, dueDay),
  }
}

const roundUpTo = (x, step) => Math.ceil(x / step) * step
const roundDownTo = (x, step) => Math.floor(x / step) * step

export function evaluateTakeoverProduct({ product, baseline, input, asOf, plafonOverride = null, tenorMonthsOverride = null }) {
  const topup = input.mode === 'topup'
  const tenorMonths = tenorMonthsOverride ?? input.tenorMonths
  const f = product.fees
  // Appraisal, notaris & APHT and asuransi the bank leaves unpublished take the market estimate; a published 0 stays 0.
  const thirdParty = (plafon) => ({
    appraisal: f.appraisal ?? MARKET_ESTIMATE.appraisal,
    notary: f.notary ?? Math.round((plafon * MARKET_ESTIMATE.notaryBps) / 10_000),
    insurance: f.insurance ?? Math.round((plafon * MARKET_ESTIMATE.insurancePerMilleYear * tenorMonths) / 12_000),
  })
  const feesAt = (plafon) => {
    const t = thirdParty(plafon)
    return adminFee(f, plafon) + t.appraisal + t.notary + t.insurance
  }
  const prov = f.provisionBps / 10_000
  // No published LTV: a top-up is sized on the conservative reference and marked for the bank to confirm.
  const ltvAssumed = !known(product.eligibility.maximumLtvBps)
  const maxLtvBps = ltvAssumed ? REFERENCE_LTV_BPS : product.eligibility.maximumLtvBps
  const maxPlafon = input.propertyValue ? roundDownTo((input.propertyValue * maxLtvBps) / 10_000, 5_000_000) : null
  const needFor = (cash) => roundUpTo(cash / (1 - prov), 5_000_000)

  let principal = baseline.outstanding
  let minPlafon = baseline.outstanding
  if (topup) {
    const plan = (fixedFees) => {
      minPlafon = needFor(baseline.outstanding + fixedFees + baseline.exit.total)
      const wanted = needFor(baseline.outstanding + input.requestedTopup + fixedFees + baseline.exit.total)
      const upper = Math.max(minPlafon, maxPlafon ?? wanted)
      return Math.min(Math.max(plafonOverride ?? Math.min(wanted, upper), minPlafon), upper)
    }
    // Fees that are a share of the plafon depend on the plafon itself: estimate once, then settle.
    principal = plan(feesAt(baseline.outstanding))
    principal = plan(feesAt(principal))
  }
  const provision = Math.round(principal * prov)
  const treatment = topup ? 'deducted' : 'upfront'
  const t = thirdParty(principal)
  const costs = [
    { code: 'old_bank_penalty', rateBps: baseline.exit.penaltyBps, amount: baseline.exit.penalty, treatment, estimated: baseline.exit.penaltyEstimated },
    { code: 'old_bank_admin', amount: baseline.exit.admin, treatment, estimated: true },
    { code: 'provision', rateBps: f.provisionBps, amount: provision, treatment, estimated: f.estimated === true },
    { code: 'admin', amount: adminFee(f, principal), treatment, estimated: f.estimated === true },
    { code: 'appraisal', amount: t.appraisal, treatment, estimated: true },
    { code: 'notary', amount: t.notary, treatment, estimated: true },
    { code: 'insurance', amount: t.insurance, treatment, estimated: true },
  ]
  const sim = simulateLoan({ product, principal, termMonths: tenorMonths })
  const comparison = calculateTakeoverScenario({ current: { payments: baseline.payments }, proposed: { payments: sim.payments }, costs })
  const topupResult =
    topup && input.propertyValue
      ? calculateTopupScenario({
          propertyValue: input.propertyValue,
          maxLtvBps,
          oldOutstanding: baseline.outstanding,
          newLoanAmount: principal,
          deductedCosts: costs,
          requestedTopup: input.requestedTopup,
        })
      : null

  const dtiRatio = input.monthlyIncome > 0 ? (sim.payment + input.otherDebt) / input.monthlyIncome : null
  const reasons = []
  let eligibility = eligibilityFromDti(dtiRatio, product.eligibility.maximumDtiBps)
  if (dtiRatio === null) reasons.push('Penghasilan belum diisi; kelayakan akan dihitung setelah data lengkap')
  else if (!known(product.eligibility.maximumDtiBps)) reasons.push(`Batas rasio cicilan ${product.bank.name} belum diumumkan; perlu konfirmasi bank`)
  else if (eligibility !== 'estimated_eligible') reasons.push(`Rasio cicilan di atas batas ${product.eligibility.maximumDtiBps / 100}% ${product.bank.name}`)
  // No purposes recorded (catalog rows filled outside the admin form) = no top-up purpose accepted, as the form shows it.
  const purposeOk = !topup || (product.eligibility.purposes ?? []).includes(input.purpose)
  if (!purposeOk) {
    eligibility = 'not_eligible'
    reasons.unshift(`Tujuan dana belum sesuai kebijakan ${product.bank.name}`)
  }
  // The reference only sizes a top-up; it never rules a program out (the bank's own limit may be higher).
  const withinLtv = maxPlafon === null || ltvAssumed ? null : principal <= maxPlafon
  if (withinLtv === false) {
    eligibility = 'not_eligible'
    reasons.push(`Plafon melebihi LTV maksimal ${maxLtvBps / 100}%`)
  }
  if (ltvAssumed && eligibility !== 'not_eligible') {
    eligibility = 'needs_review'
    reasons.push(`Batas LTV ${product.bank.name} belum diumumkan; perlu konfirmasi bank${topup ? `, dana dihitung dengan patokan ${REFERENCE_LTV_BPS / 100}%` : ''}`)
  } else if (maxPlafon === null && eligibility === 'estimated_eligible') {
    eligibility = 'needs_review'
    reasons.push('Nilai properti belum diisi, LTV belum dapat dicek')
  }
  if (input.disputed && eligibility === 'estimated_eligible') {
    eligibility = 'needs_review'
    reasons.push('Properti bersengketa perlu pemeriksaan manual')
  }
  if (tenorMonths > product.eligibility.maximumTenorMonths) {
    eligibility = 'not_eligible'
    reasons.push('Tenor melebihi batas program')
  }
  if (belowMinimumTenor(product, tenorMonths)) {
    eligibility = 'not_eligible'
    reasons.push(minimumTenorReason(product))
  }
  const upfront = comparison.costs.upfront
  return {
    productId: product.id,
    productVersion: product.version,
    product,
    bank: product.bank,
    name: product.name,
    lastVerifiedAt: product.lastVerifiedAt,
    stale: isStale(product, asOf),
    mode: input.mode,
    tenorMonths,
    principal,
    minPlafon,
    maxPlafon,
    maxLtvBps,
    ltvAssumed,
    payment: sim.payment,
    paymentAfterFixed: sim.paymentAfterFixed,
    fixedMonths: sim.fixedMonths,
    fixedRateBps: sim.fixedRateBps,
    floatingRateBps: sim.floatingRateBps,
    floatingEstimated: sim.floatingEstimated,
    totalPayment: sim.totalPayment,
    totalInterest: sim.totalInterest,
    costs,
    feesTotal: comparison.costs.totalEconomicCost,
    monthlyDiff: comparison.firstMonthBenefit,
    breakEven: comparison.breakEven,
    sustainedBreakEvenMonth: comparison.sustainedBreakEvenMonth,
    netSaving: comparison.netSaving,
    horizonMonths: comparison.horizonMonths,
    topup: topupResult,
    ltvRatio: input.propertyValue ? principal / input.propertyValue : null,
    dtiRatio,
    maxDtiBps: product.eligibility.maximumDtiBps,
    eligibility,
    reasons,
    purposeOk,
    paymentWithinCap: !input.maxPayment || sim.payment <= input.maxPayment,
    upfrontCosts: upfront,
    totalCost: sim.totalPayment + comparison.costs.totalEconomicCost,
  }
}

const gapOf = (x) => (x.topup ? Math.max(0, x.topup.fundingGap) : 0)

export const TAKEOVER_SORTS = {
  total: { label: 'Biaya total terendah', compare: (a, b) => a.totalCost - b.totalCost },
  cicilan: { label: 'Cicilan terendah', compare: (a, b) => a.payment - b.payment },
  fixed: { label: 'Fixed terlama', compare: (a, b) => b.fixedMonths - a.fixedMonths || a.totalCost - b.totalCost },
  bunga: { label: 'Total bunga terendah', compare: (a, b) => a.totalInterest - b.totalInterest },
  // Top-up order (doc 02 OPT-07): eligible → funds met → within comfort → costs → total → longer fixed.
  rekomendasi: {
    label: 'Rekomendasi',
    compare: (a, b) =>
      RANK[a.eligibility] - RANK[b.eligibility] ||
      (gapOf(a) > 0) - (gapOf(b) > 0) ||
      !a.paymentWithinCap - !b.paymentWithinCap ||
      a.feesTotal - b.feesTotal ||
      a.totalCost - b.totalCost ||
      b.fixedMonths - a.fixedMonths,
  },
}

export const GOAL_SORT = { lower_payment: 'cicilan', longer_fixed: 'fixed', shorter_tenor: 'total', lower_interest: 'bunga' }

export function defaultTakeoverSort(input) {
  return input.mode === 'topup' ? 'rekomendasi' : (GOAL_SORT[input.goal] ?? 'total')
}

export function compareTakeoverPrograms({ products, baseline, input, asOf, sort }) {
  const activeSort = sort ?? defaultTakeoverSort(input)
  const items = products
    .filter((p) => p.productTypes.includes(input.mode === 'topup' ? 'topup' : 'takeover') && isAvailable(p, asOf))
    .map((product) => evaluateTakeoverProduct({ product, baseline, input, asOf }))
    .sort(TAKEOVER_SORTS[activeSort].compare)
  const fresh = items.filter((x) => !x.stale)
  let match
  if (input.mode === 'topup') {
    const best = [...fresh].sort(TAKEOVER_SORTS.rekomendasi.compare)[0]
    match = best && best.eligibility === 'estimated_eligible' && gapOf(best) === 0 ? best : undefined
  } else {
    match = input.monthlyIncome > 0 ? fresh.filter((x) => x.eligibility !== 'not_eligible').sort(TAKEOVER_SORTS[GOAL_SORT[input.goal] ?? 'total'].compare)[0] : undefined
  }
  return { asOf, sort: activeSort, items: items.map((x) => ({ ...x, recommended: x === match })) }
}
