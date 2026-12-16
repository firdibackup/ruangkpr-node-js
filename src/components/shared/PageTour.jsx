import { useEffect, useId, useState } from 'react'
import { EVENTS, Joyride } from 'react-joyride'
import { BookOpenIcon } from 'lucide-react'
import { api } from '@/data/api'
import { TOURS } from '@/data/tours'
import { Button } from '@/components/ui/button'

// Tours auto-started in this page session; the snapshot's `toursSeen` only catches up on the next load.
const started = new Set()

// The sidebar and the bottom nav share a tour name, so pick the element that is actually rendered.
const find = (name) => [...document.querySelectorAll(`[data-tour="${name}"]`)].find((el) => el.getClientRects().length > 0) ?? null

// Only steps whose element is on screen now, so "2 dari 5" counts what the user will actually see.
const stepsFor = (id) =>
  TOURS[id].filter((s) => !s.target || find(s.target)).map((s) => ({ ...s, target: s.target ? () => find(s.target) : 'body' }))

const OPTIONS = {
  skipBeacon: true,
  dismissKeyAction: false, // Esc ends the whole tour (handled below), not just the step
  overlayClickAction: false,
  overlayColor: 'color-mix(in srgb, black 60%, transparent)', // neutral dim, not the brand tint
  spotlightPadding: 8,
  spotlightRadius: 20,
  scrollOffset: 120, // clears the sticky mobile header and the sticky "Atur Dashboard" toolbar
}
const LOCALE = { back: 'Kembali', close: 'Tutup', last: 'Selesai', next: 'Lanjut', nextWithProgress: 'Lanjut', open: 'Buka panduan', skip: 'Lewati' }

// "Panduan" button for a page header: runs the page's tour once on its own, then again on every click.
export function PageTour({ id, seen, ready = true }) {
  const [steps, setSteps] = useState(null)
  const done = seen?.includes(id) ?? false
  const start = () => {
    const next = stepsFor(id)
    if (next.length) setSteps(next)
    return next.length > 0
  }

  useEffect(() => {
    if (!ready || done || started.has(id)) return
    // ponytail: fixed delay so the dashboard grid has measured and mounted its widgets before targets are checked; wait on a MutationObserver if a page ever mounts slower.
    const timer = setTimeout(() => {
      if (!start()) return
      started.add(id)
      api.dashboard.markTourSeen(id).catch(() => {})
    }, 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready, done])

  useEffect(() => {
    if (!steps) return
    const onKey = (e) => e.key === 'Escape' && setSteps(null)
    // Joyride scrolls to each step itself. A swipe or the wheel would push the tooltip's buttons off screen while
    // the overlay still covers the page; two fingers (zoom) stay allowed.
    const hold = (e) => !(e.touches?.length > 1) && !e.ctrlKey && e.preventDefault()
    window.addEventListener('keydown', onKey)
    window.addEventListener('touchmove', hold, { passive: false })
    window.addEventListener('wheel', hold, { passive: false })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchmove', hold)
      window.removeEventListener('wheel', hold)
    }
  }, [steps])

  return (
    <>
      <Button variant="neutral" size="icon" data-tour="tour-button" aria-label="Panduan halaman ini" title="Panduan halaman ini" onClick={start}>
        <BookOpenIcon className="size-5" aria-hidden />
      </Button>
      {steps && (
        <Joyride
          run
          continuous
          steps={steps}
          options={{ ...OPTIONS, scrollDuration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 300 }}
          locale={LOCALE}
          tooltipComponent={TourTooltip}
          onEvent={({ type }) => type === EVENTS.TOUR_END && setSteps(null)}
        />
      )}
    </>
  )
}

function TourTooltip({ backProps, primaryProps, skipProps, index, size, isLastStep, step, tooltipProps }) {
  const titleId = useId()
  const bodyId = useId()
  return (
    <div {...tooltipProps} aria-labelledby={titleId} aria-describedby={bodyId} className="flex w-[min(360px,calc(100vw-32px))] flex-col gap-3 rounded-card bg-card p-5 text-foreground shadow-pop">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="text-[22px] leading-7 font-display text-pretty">
          {step.title}
        </h2>
        <span className="shrink-0 text-xs font-bold text-muted-foreground">
          {index + 1} dari {size}
        </span>
      </div>
      <p id={bodyId} className="text-sm leading-[21px] text-foreground">
        {step.content}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {!isLastStep && (
          <Button variant="ghost" size="sm" className="-ml-3" {...skipProps}>
            Lewati
          </Button>
        )}
        <div className="ml-auto flex gap-2">
          {index > 0 && (
            <Button variant="neutral" size="sm" {...backProps}>
              Kembali
            </Button>
          )}
          <Button size="sm" {...primaryProps}>
            {isLastStep ? 'Selesai' : 'Lanjut'}
          </Button>
        </div>
      </div>
    </div>
  )
}
