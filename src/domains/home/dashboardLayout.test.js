import { describe, expect, it } from 'vitest'
import { CATEGORIES, COLS, DEFAULT_LAYOUT, MAX_H, NO_OPPORTUNITY_LAYOUT, NO_PROPERTY_LAYOUT, NO_SCHEDULE_LAYOUT, WIDGET, WIDGETS, addWidget, moveWidget, normalizeLayout, readingOrder, removeWidget, resizeWidget, sameLayout } from './dashboardLayout'
import { WIDGET_VIEWS } from './widgets'

const at = (layout, id) => layout.find((l) => l.i === id)
const overlaps = (layout) => layout.some((a, i) => layout.slice(i + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))
const ids = (layout) => readingOrder(layout).map((l) => l.i)

describe('normalizeLayout', () => {
  it('falls back to the default board when nothing valid was saved', () => {
    expect(normalizeLayout(undefined)).toEqual(DEFAULT_LAYOUT)
    expect(normalizeLayout('rusak')).toEqual(DEFAULT_LAYOUT)
    expect(normalizeLayout([])).toEqual([]) // an emptied board stays empty
  })

  it('drops unknown and duplicate widgets, clamps sizes, and closes gaps', () => {
    const layout = normalizeLayout([
      { i: 'health', x: 10, y: 40, w: 1, h: 99 },
      { i: 'health', x: 0, y: 0, w: 6, h: 6 },
      { i: 'chart', x: 0, y: 0, w: 4, h: 4 },
      { i: 'agenda', x: 0, y: 0 },
    ])
    expect(layout).toEqual([
      { i: 'health', x: 8, y: 0, w: 4, h: MAX_H }, // minW 4 pulls x back inside the grid; gap closed
      { i: 'agenda', x: 0, y: 0, w: 4, h: 6 }, // missing size → widget default
    ])
  })

  it('gives every widget a view and a gallery tab, and only Sisa pokok as a chart on the default board', () => {
    expect(WIDGETS.filter((w) => !WIDGET_VIEWS[w.id] || !CATEGORIES.some((c) => c.id === w.category)).map((w) => w.id)).toEqual([])
    expect(DEFAULT_LAYOUT.filter((l) => WIDGET[l.i].category === 'chart').map((l) => l.i)).toEqual(['balanceProjection'])
  })

  it('leads with Sisa pokok and Pembayaran, then Health, Peluang and Agenda', () => {
    expect(ids(DEFAULT_LAYOUT)).toEqual(['balanceProjection', 'nextPayment', 'health', 'opportunity', 'agenda'])
  })

  it('shows KPR Saya instead of the curve when there is no schedule to draw', () => {
    expect(ids(NO_SCHEDULE_LAYOUT)).toEqual(['myKpr', 'nextPayment', 'health', 'agenda', 'opportunity'])
  })

  it('without Peluang, Amortisasi takes its place under Sisa pokok', () => {
    expect(ids(NO_OPPORTUNITY_LAYOUT)).toEqual(['balanceProjection', 'nextPayment', 'health', 'amortization', 'agenda'])
    expect(at(NO_OPPORTUNITY_LAYOUT, 'amortization')).toMatchObject({ x: 0, y: at(NO_OPPORTUNITY_LAYOUT, 'balanceProjection').h })
  })

  it('every starting board is already compact', () => {
    for (const layout of [DEFAULT_LAYOUT, NO_PROPERTY_LAYOUT, NO_SCHEDULE_LAYOUT, NO_OPPORTUNITY_LAYOUT]) expect(sameLayout(normalizeLayout(layout), layout)).toBe(true)
  })
})

describe('board edits', () => {
  it('adds widgets into the first gap they fit, side by side, and removes without leaving a gap', () => {
    const tiles = ['outstanding', 'rate', 'progress'].reduce(addWidget, DEFAULT_LAYOUT)
    expect(['outstanding', 'rate', 'progress'].map((id) => at(tiles, id))).toMatchObject([
      { x: 0, y: 16, w: 4, h: 4 },
      { x: 4, y: 16 },
      { x: 8, y: 16 },
    ])
    const noAgenda = removeWidget(DEFAULT_LAYOUT, 'agenda')
    expect(at(addWidget(noAgenda, 'outstanding'), 'outstanding')).toMatchObject({ x: 8, y: 10 }) // under Health
    expect(at(removeWidget(DEFAULT_LAYOUT, 'health'), 'agenda').y).toBe(5)
  })

  it('moving up/down trades places with the neighbour in the same column', () => {
    const up = moveWidget(DEFAULT_LAYOUT, 'health', 'up')
    expect(ids(up).slice(0, 3)).toEqual(['balanceProjection', 'health', 'nextPayment'])
    expect(sameLayout(moveWidget(up, 'health', 'down'), DEFAULT_LAYOUT)).toBe(true)
    const oppFirst = moveWidget(DEFAULT_LAYOUT, 'opportunity', 'up')
    expect(at(oppFirst, 'opportunity').y).toBe(0)
    expect(at(oppFirst, 'balanceProjection').y).toBe(6)
  })

  it('moves nothing past the edges and never overlaps', () => {
    expect(moveWidget(DEFAULT_LAYOUT, 'balanceProjection', 'up')).toBe(DEFAULT_LAYOUT)
    expect(moveWidget(DEFAULT_LAYOUT, 'balanceProjection', 'left')).toBe(DEFAULT_LAYOUT)
    expect(moveWidget(DEFAULT_LAYOUT, 'health', 'right')).toBe(DEFAULT_LAYOUT)
    const shifted = moveWidget(DEFAULT_LAYOUT, 'balanceProjection', 'right')
    expect(at(shifted, 'balanceProjection').x).toBe(1)
    expect(overlaps(shifted)).toBe(false)
  })

  it('resizes within the widget limits and the grid edge, pushing neighbours down', () => {
    expect(at(resizeWidget(DEFAULT_LAYOUT, 'health', 3, 0), 'health').w).toBe(COLS - 8)
    expect(at(resizeWidget(DEFAULT_LAYOUT, 'health', -3, -3), 'health')).toMatchObject({ w: 4, h: 4 })
    const taller = resizeWidget(DEFAULT_LAYOUT, 'health', 0, 2)
    expect(at(taller, 'agenda').y).toBe(12)
    expect(overlaps(taller)).toBe(false)
  })
})
