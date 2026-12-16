import { Fragment, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRightIcon, ChevronDownIcon, TriangleAlertIcon } from 'lucide-react'
import { api } from '@/data/api'
import { useResource } from '@/lib/hooks'
import { dateShort, monthYear, percentBps, rupiah, rupiahShort, tenorLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/AppShell'
import { PageTour } from '@/components/shared/PageTour'
import { Disclaimer, ErrorPanel, Notice, Panel, PageSkeleton, PanelTitle, StatTile, SummaryRows } from '@/components/shared/ui'
import { deriveMortgage } from './derive'
import { rateTypeLabel } from './setupMeta'

const DISCLAIMER = 'Proyeksi berdasarkan data KPR yang kamu masukkan. Bunga mengambang dan pembayaran aktual dapat berubah mengikuti kebijakan bank.'

function useMortgageSchedule() {
  const res = useResource(() => api.dashboard.getSnapshot())
  const m = res.data?.mortgages.find((x) => x.status === 'active') ?? null
  return { ...res, m, d: m ? deriveMortgage(m, res.data.clock) : null }
}

function PartialSchedule({ d }) {
  const navigate = useNavigate()
  if (d.scheduleError) {
    return (
      <Notice tone="bad" title="Jadwal amortisasi belum dapat dihitung." action={<Button size="xs" onClick={() => navigate('/monitoring/setup/1?edit=mykpr')}>Perbaiki data</Button>}>
        {d.scheduleError.message} Periksa sisa pokok, tenor, dan periode bunga.
      </Notice>
    )
  }
  return (
    <Panel tone="soft" className="items-start gap-2.5 sm:p-8">
      <PanelTitle>Jadwal belum bisa dihitung lengkap.</PanelTitle>
      <p className="max-w-[60ch] text-sm leading-[21px] text-muted-foreground">Data yang belum tersedia: {d.scheduleMissing.join(', ')}. Kami tidak menampilkan jadwal perkiraan tanpa data ini.</p>
      <Button size="md" className="mt-2" onClick={() => navigate('/monitoring/setup/1?edit=mykpr')}>
        Lengkapi data bunga
        <ArrowRightIcon aria-hidden />
      </Button>
    </Panel>
  )
}

// Round steps (1, 2 or 5 × 10ⁿ) that cover the tallest bar in three to five gridlines.
function axisTicks(max) {
  const raw = max / 4
  const unit = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].find((k) => k * unit >= raw) * unit
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

export function AmortizationPage() {
  const { data, error, reload, m, d } = useMortgageSchedule()
  if (!data) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />
  if (!m) return <Navigate to="/my-kpr" replace />
  const s = d.schedule
  const header = <PageHeader title="Jadwal amortisasi" subtitle={`${m.bankName} · KPR aktif`} crumb="KPR Saya / Pembayaran / Jadwal amortisasi" back="/my-kpr/payment" actions={s && <PageTour id="amortization" seen={data.toursSeen} />} />
  if (!s) {
    return (
      <>
        {header}
        <PartialSchedule d={d} />
      </>
    )
  }
  const last = s.rows.at(-1)
  const maxPay = Math.max(...s.yearly.map((y) => y.payment))
  const ticks = axisTicks(maxPay)
  const top = ticks.at(-1)
  const floating = s.assumptions.find((a) => a.rateType === 'floating' && a.estimated)
  return (
    <>
      {header}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel data-tour="amort-chart">
          <PanelTitle sub="Dalam juta rupiah">Pokok dan bunga per tahun</PanelTitle>
          <div className="flex gap-5 text-[13px] font-semibold" aria-hidden>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-chart-principal" />
              Pokok
            </span>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-chart-interest" />
              Bunga
            </span>
          </div>
          <div role="img" aria-label={`Pokok dan bunga per tahun, ${s.yearly.length} tahun. Rincian tersedia di tabel jadwal.`}>
            <div className="relative h-60">
              {ticks.map((t) => (
                <div key={t} className="absolute inset-x-0 flex translate-y-1/2 items-center gap-2 text-xs text-muted-foreground" style={{ bottom: `${(t / top) * 100}%` }} aria-hidden>
                  <span className="w-7 shrink-0 tabular">{(t / 1e6).toLocaleString('id-ID')}</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              ))}
              <div className="absolute inset-y-0 right-0 left-9 flex items-stretch gap-1 sm:gap-2">
                {s.yearly.map((y) => (
                  <div key={y.year} title={`${y.year}: pokok ${rupiahShort(y.principal)}, bunga ${rupiahShort(y.interest)}`} className="flex min-w-0 flex-1 flex-col items-center justify-end">
                    <div className="flex w-full max-w-7 flex-col overflow-hidden rounded-t-[3px]" style={{ height: `${(y.payment / top) * 100}%` }}>
                      <div className="bg-chart-interest" style={{ height: `${(y.interest / y.payment) * 100}%` }} />
                      <div className="flex-1 bg-chart-principal" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-3 ml-9 flex gap-1 sm:gap-2" aria-hidden>
              {s.yearly.map((y, i) => (
                <span key={y.year} className="min-w-0 flex-1 text-center text-xs text-muted-foreground">
                  {s.yearly.length > 8 && i % 2 ? '' : `'${y.year.slice(2)}`}
                </span>
              ))}
            </div>
          </div>
          <table className="sr-only">
            <caption>Total pokok dan bunga per tahun</caption>
            <thead>
              <tr>
                <th scope="col">Tahun</th>
                <th scope="col">Pokok</th>
                <th scope="col">Bunga</th>
              </tr>
            </thead>
            <tbody>
              {s.yearly.map((y) => (
                <tr key={y.year}>
                  <th scope="row">{y.year}</th>
                  <td>{rupiah(y.principal)}</td>
                  <td>{rupiah(y.interest)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {floating && floating.startMonth > 0 && (
            <p className="text-[13px] leading-5 text-muted-foreground">
              Mulai {dateShort(s.rows[floating.startMonth].dueDate)} memakai estimasi bunga mengambang {percentBps(floating.annualRateBps)}.
            </p>
          )}
        </Panel>
        <Panel tone="soft" data-tour="amort-summary" className="gap-2">
          <PanelTitle>Sisa yang akan dibayar</PanelTitle>
          <SummaryRows
            rows={[
              { k: 'Pokok', v: rupiah(s.totals.principal) },
              { k: 'Estimasi bunga', v: rupiah(s.totals.interest) },
              { k: 'Total', v: rupiah(s.totals.payment), strong: true },
              { k: 'Sisa tenor', v: tenorLabel(s.rows.length) },
              { k: 'Perkiraan lunas', v: monthYear(last.dueDate) },
            ]}
          />
          <p data-tour="amort-rate" className="border-t border-border pt-4 text-[13px] leading-5 text-muted-foreground">
            Asumsi bunga {s.assumptions.map((a) => `${rateTypeLabel(a.rateType).toLowerCase()} ${percentBps(a.annualRateBps)}${a.estimated ? ' (estimasi)' : ''}`).join(', lalu ')}. Cicilan anuitas.
          </p>
        </Panel>
      </div>
      <Panel className="gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PanelTitle>Cicilan mendatang</PanelTitle>
          <Button asChild variant="outline" size="md" data-tour="amort-full">
            <Link to="/my-kpr/amortization/jadwal">
              Lihat jadwal lengkap
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        </div>
        <table className="w-full border-collapse text-[13px] tabular sm:text-sm">
          <caption className="sr-only">Tiga cicilan mendatang</caption>
          <thead className="text-left text-muted-foreground">
            <tr className="*:py-3 *:pr-2 *:font-medium">
              <th scope="col">Jatuh tempo</th>
              <th scope="col">Pokok</th>
              <th scope="col">Bunga</th>
              <th scope="col" className="max-sm:hidden">Sisa pokok</th>
            </tr>
          </thead>
          <tbody>
            {s.rows.slice(0, 3).map((r) => (
              <tr key={r.month} className="border-t border-border text-left *:py-3.5 *:pr-2 *:font-bold">
                <th scope="row">{dateShort(r.dueDate)}</th>
                <td>{rupiah(r.principal)}</td>
                <td>{rupiah(r.interest)}</td>
                <td className="max-sm:hidden">{rupiah(r.closingBalance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Disclaimer>{DISCLAIMER}</Disclaimer>
    </>
  )
}

const HEAD = ['Saldo awal', 'Cicilan', 'Pokok', 'Bunga', 'Sisa pokok']

export function AmortizationSchedulePage() {
  const { data, error, reload, m, d } = useMortgageSchedule()
  const [params, setParams] = useSearchParams()
  const [openYears, setOpenYears] = useState(null)
  if (!data) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />
  if (!m) return <Navigate to="/my-kpr" replace />
  const s = d.schedule
  const header = <PageHeader title="Jadwal lengkap" subtitle={`${m.bankName} · KPR aktif`} crumb="KPR Saya / Pembayaran / Jadwal amortisasi" back="/my-kpr/amortization" />
  if (!s) {
    return (
      <>
        {header}
        <PartialSchedule d={d} />
      </>
    )
  }
  const view = params.get('view') === 'tahunan' ? 'tahunan' : 'bulanan'
  const years = s.yearly.map((y) => y.year)
  const year = years.includes(params.get('year')) ? params.get('year') : years[0]
  const expandedYears = openYears ?? [year]
  const allExpanded = years.every((y) => expandedYears.includes(y))
  const set = (patch) => setParams({ view, ...patch }, { replace: true })
  const floatingLabel = (bps) => `Mulai bunga mengambang, estimasi ${percentBps(bps)}`
  const rows =
    view === 'bulanan'
      ? s.rows.map((r) => ({ key: r.month, year: r.dueDate.slice(0, 4), label: dateShort(r.dueDate), rate: `${percentBps(r.annualRateBps)}${r.estimatedRate ? '*' : ''}`, estimate: r.estimatedRate, cells: [r.openingBalance, r.payment, r.principal, r.interest, r.closingBalance], banner: r.periodChanged && r.rateType === 'floating' ? floatingLabel(r.annualRateBps) : r.periodChanged ? `Mulai periode bunga ${percentBps(r.annualRateBps)}` : '' }))
      : s.yearly.map((y) => ({ key: y.year, label: y.year, rate: `${y.minRateBps === y.maxRateBps ? percentBps(y.minRateBps) : `${percentBps(y.minRateBps)}–${percentBps(y.maxRateBps)}`}${y.containsEstimate ? '*' : ''}`, estimate: y.containsEstimate, cells: [y.openingBalance, y.payment, y.principal, y.interest, y.closingBalance], banner: y.containsTransition ? floatingLabel(y.transitionRateBps) : '' }))
  const groups = view === 'bulanan'
    ? s.yearly.map((y) => ({ ...y, rows: rows.filter((r) => r.year === y.year), open: expandedYears.includes(y.year) }))
    : [{ year: 'all', rows, open: true }]

  return (
    <>
      {header}
      <Panel className="gap-[18px] sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="text-sm font-semibold text-muted-foreground" id="view-label">
              Tampilan
            </span>
            <div role="group" aria-labelledby="view-label" className="flex gap-1 rounded-md border border-border bg-card p-1">
              {[
                ['bulanan', 'Bulanan'],
                ['tahunan', 'Tahunan'],
              ].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={view === k} onClick={() => set({ view: k })} className={cn('h-11 rounded-sm px-[18px] text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring', view === k ? 'bg-secondary text-primary' : 'text-muted-foreground hover:text-foreground')}>
                  {l}
                </button>
              ))}
            </div>
            {view === 'bulanan' && (
              <Button variant="neutral" size="sm" onClick={() => setOpenYears(allExpanded ? [] : years)}>
                {allExpanded ? 'Tutup semua tahun' : 'Buka semua tahun'}
              </Button>
            )}
          </div>
          <span className="text-[13px] text-muted-foreground">Sumber: KPR aktif · sisa pokok</span>
        </div>
        <p className="text-sm text-muted-foreground">
          {view === 'bulanan' ? `${s.rows.length} angsuran · ${monthYear(s.rows[0].dueDate)} – ${monthYear(s.rows.at(-1).dueDate)}. Buka tahun untuk melihat rincian bulanan.` : 'Ringkasan seluruh tahun sampai akhir jadwal.'}
        </p>
        {groups.map((group) => <section key={group.year} className="min-w-0 overflow-hidden rounded-2xl border border-border">
          {view === 'bulanan' && <h2>
            <button type="button" aria-expanded={group.open} aria-controls={`amort-year-${group.year}`} onClick={() => setOpenYears(group.open ? expandedYears.filter((y) => y !== group.year) : [...expandedYears, group.year])} className="flex min-h-16 w-full items-center gap-3 bg-muted px-4 py-3 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5">
              <ChevronDownIcon aria-hidden className={cn('size-5 shrink-0 text-primary', !group.open && '-rotate-90')} />
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
                <span className="font-bold">Tahun {group.year}<span className="ml-3 text-sm font-normal text-muted-foreground">{group.rows.length} angsuran</span></span>
                <span className="text-sm text-muted-foreground">Total cicilan <span className="font-bold text-foreground tabular">{rupiah(group.payment)}</span></span>
              </span>
            </button>
          </h2>}
        <div id={`amort-year-${group.year}`} hidden={!group.open} className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={`Tabel jadwal amortisasi ${group.year === 'all' ? 'tahunan' : group.year} (dapat digeser)`}>
          <table className="w-full min-w-[860px] border-collapse text-[13px] tabular">
            <caption className="sr-only">Jadwal amortisasi {view === 'bulanan' ? `bulanan tahun ${group.year}` : 'tahunan'}. Tanda * = bunga estimasi.</caption>
            <thead className="bg-muted text-xs font-extrabold text-muted-foreground">
              <tr>
                <th scope="col" className="sticky left-0 bg-muted px-[18px] py-3.5 text-left">
                  {view === 'bulanan' ? 'Tanggal angsuran' : 'Tahun'}
                </th>
                <th scope="col" className="px-3 py-3.5 text-left">
                  Bunga tahunan
                </th>
                {HEAD.map((h) => (
                  <th key={h} scope="col" className="px-3 py-3.5 text-right last:pr-[18px]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group.rows.map((r) => (
                <Fragment key={r.key}>
                  {r.banner && (
                    <tr>
                      <td colSpan={7} className="border-t border-warning-border bg-warning-bg px-[18px] py-2.5 text-[13px] font-bold text-warning">
                        <span className="flex items-center gap-2">
                          <TriangleAlertIcon className="size-4" aria-hidden />
                          {r.banner}
                        </span>
                      </td>
                    </tr>
                  )}
                  <tr className="border-t border-border">
                    <th scope="row" className="sticky left-0 bg-card px-[18px] py-3 text-left font-bold">
                      {r.label}
                    </th>
                    <td className={cn('px-3 py-3 font-semibold', r.estimate && 'text-warning')}>{r.rate}</td>
                    {r.cells.map((c, i) => (
                      <td key={HEAD[i]} className={cn('px-3 py-3 text-right last:pr-[18px]', i === 1 && 'font-bold')}>
                        {rupiah(c)}
                      </td>
                    ))}
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        </section>)}
        <PanelTitle>Total seluruh jadwal</PanelTitle>
        <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
          <StatTile label="Total cicilan" value={rupiah(s.totals.payment)} />
          <StatTile label="Total pokok" value={rupiah(s.totals.principal)} />
          <StatTile label="Total bunga" value={rupiah(s.totals.interest)} />
          <StatTile label="Sisa pokok" value={rupiah(s.totals.endingBalance)} />
        </div>
        <Disclaimer>{DISCLAIMER} Tanda * = bunga estimasi. Cicilan terakhir disesuaikan untuk pembulatan.</Disclaimer>
      </Panel>
    </>
  )
}
