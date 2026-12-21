// Default estimates and guidance used by the calculation engine, independent of product fixtures.
export const OLD_BANK_POLICY = { penaltyBps: 200, admin: 1_000_000 }
// Scenario figures where a bank publishes none (same as the website calculator), always shown as estimates:
// floating after the fixed period 13%/yr; on a take over or top-up, appraisal Rp1,5 jt, notaris & APHT 1% of the
// plafon, asuransi jiwa 0,55‰ + kebakaran 0,294‰ of the plafon per year of tenor. A catalog figure always wins.
export const MARKET_ESTIMATE = { floatingRateBps: 1300, appraisal: 1_500_000, notaryBps: 100, insurancePerMilleYear: 0.55 + 0.294 }
// Conservative LTV (the Properti step's reference), the top-up limit where a bank publishes none.
export const REFERENCE_LTV_BPS = 7000
export const STALE_AFTER_DAYS = 30
export const CAPACITY_RATIO_BPS = 3500
