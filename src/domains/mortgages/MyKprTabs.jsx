import { Suspense, lazy, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowRightIcon, CalendarDaysIcon, CheckIcon, CircleAlertIcon, CircleCheckIcon, ExternalLinkIcon, MapPinIcon, PaperclipIcon, PencilIcon } from 'lucide-react'
import { brand } from '@/brand/brand'
import { api } from '@/data/api'
import { uploadHint } from '@/data/documentRules'
import { addDays, daysUntil } from '@/calculations/dates'
import { useForm } from '@/lib/hooks'
import { CERTIFICATES, PROPERTY_TYPES, dateLong, dateShort, daysLabel, intInput, labelOf, moneyInput, monthName, monthYear, percentBps, percentProgress, percentRatio, rupiah, signedRupiah, tenorLabel, toInt, toMoney } from '@/lib/format'
import { CITIES } from '@/lib/regions'
import { cn } from '@/lib/utils'
import { GEOAPIFY_KEY, googleMapsUrl, pointLabel, staticMapUrl } from '@/lib/geo'
import { Button } from '@/components/ui/button'
import { ComboboxField, DateField, FieldShell, FormGrid, MoneyField, NumberField, RadioCards, SelectField, TextField } from '@/components/shared/fields'
import { FormDialog } from '@/components/shared/dialogs'
import { UploadRow } from '@/components/shared/UploadRow'
import { Timeline } from '@/components/shared/progress'
import { Chip, Disclaimer, EstimateTag, MoreLink, Notice, Panel, PanelTitle, ProgressBar, Skeleton, Spinner, SummaryRows } from '@/components/shared/ui'
import { progressGap, rateTypeLabel } from './setupMeta'
import { filledOnly, validatePropertyStep } from './validation'

const LocationPicker = lazy(() => import('./LocationPicker'))
// Lazy: the chart library stays out of the other KPR pages.
const BalanceProjectionWidget = lazy(() => import('@/domains/home/widgets/charts').then((x) => ({ default: x.BalanceProjectionWidget })))

const TAB_GRID = 'grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]'

export function OverviewTab() {
  const { m, d, snap } = useOutletContext()
  const pendingBalanceRow = d.firstRow && m.payments?.some((p) => p.status === 'paid' && p.dueDate === d.firstRow.dueDate) ? d.firstRow : null
  const gap = d.paidRatio == null ? progressGap(m, 'mykpr') : null
  return (
    <section className={TAB_GRID} aria-label="Ringkasan KPR">
      <div className="flex min-w-0 flex-col gap-5">
        {d.schedule ? (
          <div className="flex h-[380px] flex-col [container-type:size] sm:h-[430px] [&>section]:flex-1">
            <Suspense fallback={<Skeleton className="h-full rounded-card" />}>
              <BalanceProjectionWidget m={m} d={d} />
            </Suspense>
          </div>
        ) : (
          <Panel tone="ink" className="gap-2">
            <h2 className="text-sm font-semibold">Sisa pokok{(m.outstandingEstimated || m.outstandingProjected) && ' (estimasi)'}</h2>
            <p className="text-[36px] leading-[1.15] font-display tabular sm:text-[48px]">{rupiah(m.outstandingPrincipal)}</p>
            {d.paidRatio != null && <p className="text-sm">{percentProgress(d.paidRatio)} dari pokok awal sudah lunas</p>}
          </Panel>
        )}
        <Panel>
          <PanelTitle>Perjalanan pinjaman</PanelTitle>
          {gap ? (
            <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              Progres pelunasan belum diketahui.
              <Link to={gap.to} className="flex min-h-11 items-center font-bold text-link underline">
                {gap.label}
              </Link>
            </span>
          ) : (
            <ProgressBar value={d.paidRatio * 100} size="lg" label="Progres pokok lunas" />
          )}
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Mulai</span>
              <span className="text-sm font-bold">{monthYear(m.startDate)}</span>
            </div>
            <div className="flex flex-col gap-0.5 text-center">
              <span className="text-xs text-muted-foreground">Hari ini</span>
              <span className="text-sm font-bold">{dateShort(snap.clock)}</span>
            </div>
            <div className="flex flex-col gap-0.5 text-right">
              <span className="text-xs text-muted-foreground">Perkiraan lunas</span>
              <span className="text-sm font-bold">{d.estimatedEndDate ? monthYear(d.estimatedEndDate) : 'Belum tersedia'}</span>
            </div>
          </div>
          {d.schedule && (
            <p className="text-[13px] leading-5 text-muted-foreground">
              {pendingBalanceRow
                ? `Sudah ditandai dibayar. Est. saldo ${rupiah(pendingBalanceRow.closingBalance)} mulai ${dateShort(addDays(pendingBalanceRow.dueDate, 1))}.`
                : 'Estimasi saldo diperbarui sehari setelah jatuh tempo.'}
            </p>
          )}
        </Panel>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <Panel>
          <PanelTitle>Data pinjaman</PanelTitle>
          <SummaryRows
            rows={[
              { k: 'Bank', v: m.bankName },
              m.productName && { k: 'Produk', v: m.productName },
              { k: 'Pinjaman awal', v: rupiah(m.originalPrincipal) },
              { k: 'Cicilan saat ini', v: rupiah(d.payment), tag: d.termsEstimated && <EstimateTag /> },
              { k: 'Sisa tenor', v: m.remainingTenorMonths ? `${m.remainingTenorMonths} bulan (${tenorLabel(m.remainingTenorMonths)})` : 'Belum diisi' },
              { k: 'Bunga', v: `${d.rateBps ? `${percentBps(d.rateBps)} ` : ''}${rateTypeLabel(d.termsEstimated ? 'floating' : m.currentRateType)}`, tag: d.termsEstimated && <EstimateTag /> },
              { k: 'Jatuh tempo', v: `Setiap tanggal ${m.dueDay}` },
            ]}
          />
          <Button asChild variant="outline" size="md" className="w-full justify-between">
            <Link to="/monitoring/setup/1?edit=mykpr">
              Edit data KPR
              <PencilIcon aria-hidden />
            </Link>
          </Button>
        </Panel>
        <Panel tone="soft">
          <PanelTitle>Langkah berikutnya</PanelTitle>
          <p className="text-sm leading-[21px] text-muted-foreground">Catat pembayaran bulanan dan lihat kapan bunga berubah.</p>
          <Button asChild variant="outline" size="md" className="w-full justify-between">
            <Link to="/my-kpr/payment">
              Lihat pembayaran
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        </Panel>
      </div>
    </section>
  )
}

export function PaymentTab() {
  const { m, d, snap, reload } = useOutletContext()
  const [marking, setMarking] = useState(null) // due date the dialog opens with
  const row = d.schedule?.rows.find((r) => r.dueDate === d.nextDue) ?? null
  const paid = new Map(m.payments.filter((p) => p.status === 'paid').map((p) => [p.dueDate, p]))
  const history = [...new Set([...m.payments.map((p) => p.dueDate), ...d.dueWindow])].sort().slice(-5)

  const undo = async (payment) => {
    await api.mortgages.removePayment(m.id, payment.id)
    toast('Tanda pembayaran dibatalkan.')
    reload()
  }

  return (
    <div className={TAB_GRID}>
      <div className="flex min-w-0 flex-col gap-5">
        <Panel tone="mint" className="gap-2 sm:p-8">
          <h2 className="flex items-center gap-2 text-sm font-semibold">Pembayaran berikutnya {d.termsEstimated && <EstimateTag />}</h2>
          <span className="text-[38px] leading-[1.15] font-display tabular sm:text-[52px]">{rupiah(d.payment)}</span>
          <span className="text-sm text-muted-foreground">
            Jatuh tempo {dateLong(d.nextDue)} · {daysLabel(d.daysToNextDue)}
          </span>
          {d.payableDues.includes(d.nextDue) && (
            <Button variant="ink" className="mt-4 w-full justify-between sm:w-[250px]" onClick={() => setMarking(d.nextDue)}>
              Tandai sudah dibayar
              <CheckIcon aria-hidden />
            </Button>
          )}
        </Panel>
        <Panel className="gap-2">
          <PanelTitle>Riwayat pembayaran</PanelTitle>
          <ul className="flex flex-col">
            {history.map((due) => {
              const p = paid.get(due)
              const past = due < snap.clock
              const label = `${monthName(due)} ${due.slice(0, 4)}`
              const Icon = p ? CircleCheckIcon : past ? CircleAlertIcon : CalendarDaysIcon
              return (
                <li key={due} className="flex min-h-[68px] flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2.5 text-sm last:border-b-0">
                  <Icon className={cn('size-5 shrink-0', p ? 'text-link' : past ? 'text-warning' : 'text-muted-foreground')} aria-hidden />
                  <span className="flex min-w-[120px] flex-1 basis-0 flex-col gap-0.5">
                    <span className="font-bold">{label}</span>
                    <span className="text-xs text-muted-foreground">{p ? `Dicatat ${dateShort(p.paidAt)}` : `Jatuh tempo ${dateShort(due)}`}</span>
                    {p?.proof && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground" title={p.proof.fileName}>
                        <PaperclipIcon className="size-3.5 shrink-0" aria-hidden />
                        <span className="sr-only">Bukti pembayaran:</span>
                        <span className="truncate">{p.proof.fileName}</span>
                      </span>
                    )}
                  </span>
                  <span className="ml-auto flex items-center gap-3">
                    <Chip tone={p ? 'info' : past ? 'warn' : 'mute'}>{p ? 'Dibayar' : past ? 'Belum ditandai' : 'Mendatang'}</Chip>
                    {p ? (
                      <button type="button" onClick={() => undo(p)} className="min-h-11 text-[13px] font-bold text-link underline" aria-label={`Batalkan tanda pembayaran ${label}`}>
                        Batalkan
                      </button>
                    ) : (
                      d.payableDues.includes(due) && (
                        <Button variant="outline" size="sm" onClick={() => setMarking(due)} aria-label={`Tandai pembayaran ${label}`}>
                          Tandai
                        </Button>
                      )
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
          {!m.payments.length && <p className="text-[13px] text-muted-foreground">Belum ada pembayaran yang ditandai.</p>}
          <Disclaimer>Status ini kamu catat sendiri dan tidak tersambung ke bank. Sisa pokok berkurang mengikuti tanggal jatuh tempo, bukan tanda ini.</Disclaimer>
        </Panel>
      </div>
      <Panel>
        <PanelTitle>Rincian cicilan berikutnya</PanelTitle>
        {row ? (
          <>
            <SummaryRows
              rows={[
                { k: 'Pokok', v: rupiah(row.principal) },
                { k: 'Bunga', v: rupiah(row.interest) },
              ]}
            />
            <p className="text-[13px] text-muted-foreground">Proyeksi sesuai data pinjamanmu.</p>
          </>
        ) : (
          <Notice tone="muted">Komposisi pokok/bunga belum dapat dihitung: {d.scheduleMissing.join(', ') || 'data belum lengkap'}.</Notice>
        )}
        <MoreLink to="/my-kpr/amortization">Lihat jadwal amortisasi</MoreLink>
      </Panel>
      {marking && <MarkPaidDialog onOpenChange={() => setMarking(null)} m={m} payment={d.payment} dueOptions={d.payableDues} initialDue={marking} clock={snap.clock} onDone={reload} uploadRules={snap.config.upload} />}
    </div>
  )
}

const PROOF_DOC = { label: 'Bukti pembayaran', required: false }

// Shared by the Payment tab and the Home dashboard so marking a payment is one tap from either.
export function MarkPaidDialog({ onOpenChange, m, payment = m.currentPayment, dueOptions, initialDue, clock, onDone, uploadRules }) {
  const [dueDate, setDueDate] = useState(initialDue ?? dueOptions[0] ?? '')
  const [amount, setAmount] = useState(String(payment))
  const [paidAt, setPaidAt] = useState(clock)
  const [proof, setProof] = useState(null) // the picked File
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (!(toMoney(amount) > 0)) return setError('Nominal harus lebih dari 0.')
    if (!paidAt || paidAt > clock) return setError('Tanggal bayar tidak boleh di masa depan.')
    setPending(true)
    try {
      await api.mortgages.markPaid(m.id, { dueDate, amount: toMoney(amount), paidAt, proof })
      toast('Pembayaran ditandai dibayar.')
      onOpenChange(false)
      onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }
  return (
    <FormDialog open onOpenChange={onOpenChange} title="Tandai pembayaran" description="Status ini dicatat manual oleh kamu dan tidak dikonfirmasi bank.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SelectField label="Jatuh tempo" value={dueDate} onChange={setDueDate} options={dueOptions.map((x) => ({ value: x, label: dateLong(x) }))} />
        <MoneyField label="Nominal dibayar" value={amount} onChange={setAmount} />
        <DateField label="Tanggal bayar" value={paidAt} onChange={setPaidAt} max={clock} />
        <UploadRow compact doc={{ ...PROOF_DOC, hint: `Bukti transfer: ${uploadHint(uploadRules)}.` }} rules={uploadRules} state={proof && { status: 'uploaded', fileName: proof.name }} onUpload={async (file) => setProof(file)} />
        {error && <p role="alert" className="text-[13px] font-semibold text-danger">{error}</p>}
        <Button type="submit" size="md" disabled={pending || !dueDate} aria-busy={pending}>
          {pending && <Spinner />}
          Simpan
        </Button>
      </form>
    </FormDialog>
  )
}

export function RateTab() {
  const { m, d, snap } = useOutletContext()
  const fixed = d.mode !== 'floating'
  const unknown = d.mode == null // "Belum tahu" in setup: never shown as Fixed
  const fi = d.floatingImpact
  const before = !fixed && d.previousPayment > 0 && d.previousPayment !== d.payment ? d.previousPayment : null // last cicilan under the fixed rate
  const change = fi
    ? { before: ['Saat bunga tetap', fi.currentPayment], after: ['Setelah bunga mengambang', fi.estimatedNextPayment], delta: fi.monthlyDelta, estimated: true }
    : before
      ? { before: ['Saat bunga tetap', before], after: ['Saat bunga mengambang', d.payment], delta: d.payment - before, estimated: d.termsEstimated }
      : null
  const steps = [
    ...(m.rateHistory ?? []).filter((p) => p.endDate).map((p) => ({ label: `${p.type === 'fixed' ? 'Bunga tetap' : 'Bunga mengambang'} · ${percentBps(p.rateBps)}`, sub: `${dateShort(p.startDate)} – ${dateShort(p.endDate)}`, state: 'done' })),
    unknown
      ? { label: 'Jenis bunga belum diketahui', sub: 'Saat ini', state: 'current' }
      : fixed
        ? { label: `Bunga tetap · ${percentBps(m.currentRateBps)}`, sub: m.fixedUntil ? `Sekarang – ${dateShort(m.fixedUntil)}` : 'Saat ini', state: 'current' }
        : { label: d.rateBps ? `Bunga mengambang · ${percentBps(d.rateBps)}` : 'Bunga mengambang (estimasi belum diisi)', sub: d.termsEstimated ? 'Saat ini · estimasi' : 'Aktif saat ini', state: 'current' },
    ...(fixed && m.fixedUntil ? [{ label: m.estimatedFloatingRateBps ? `Estimasi bunga mengambang · ${percentBps(m.estimatedFloatingRateBps)}` : 'Bunga mengambang (estimasi belum diisi)', sub: `Mulai ${dateShort(addDays(m.fixedUntil, 1))}`, state: 'estimate' }] : []),
  ]
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className="flex flex-col overflow-hidden rounded-card hero-gradient text-white sm:flex-row" aria-labelledby="rate-now">
          <div className="flex min-w-0 flex-1 flex-col gap-2 p-5 sm:p-8">
            <h2 id="rate-now" className="text-sm font-semibold">
              Bunga saat ini
            </h2>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-[48px] leading-[1.1] font-display tabular sm:text-[60px]">
                {unknown ? (m.currentRateBps ? percentBps(m.currentRateBps) : 'Belum diisi') : d.rateBps ? percentBps(d.rateBps) : 'Belum diisi'}
              </span>
              {!unknown && <Chip>{fixed ? 'Tetap' : 'Mengambang'}</Chip>}
              {d.termsEstimated && <EstimateTag />}
            </span>
            <span className="text-base font-semibold">{rupiah(d.payment)} per bulan</span>
            {before && (
              <span className="text-sm">
                {signedRupiah(d.payment - before)} sejak bunga tetap berakhir
              </span>
            )}
            {fixed && m.fixedUntil && (
              <span className="text-sm">
                Bunga tetap berakhir {dateLong(m.fixedUntil)} · {daysLabel(daysUntil({ fromDate: snap.clock, targetDate: m.fixedUntil }))}
              </span>
            )}
            {d.termsEstimated && (
              <span className="text-sm">
                Masa bunga tetap sudah berakhir. Perbarui bunga dari bank.
                <MoreLink tone="ink" to="/monitoring/setup/1?edit=rate">
                  Perbarui bunga
                </MoreLink>
              </span>
            )}
            {unknown && (
              <span className="text-sm">
                Jenis bunga belum diketahui
                <MoreLink tone="ink" to="/monitoring/setup/1?edit=rate">
                  Isi jenis bunga
                </MoreLink>
              </span>
            )}
            <MoreLink tone="ink" to="/explore" className="mt-auto">
              Bandingkan pilihan
            </MoreLink>
          </div>
          <img src={brand.art.rate} alt="" width={1200} height={800} decoding="async" className="h-[180px] w-full object-cover object-[60%_35%] sm:h-auto sm:w-[42%]" />
        </section>
        <Panel>
          <PanelTitle>Riwayat bunga</PanelTitle>
          <Timeline label="Riwayat dan rencana periode bunga" steps={steps} />
          <Disclaimer>Bunga mengambang bisa berubah mengikuti kebijakan bank. Angka ke depan selalu estimasi.</Disclaimer>
        </Panel>
      </div>
      <Panel tone="soft" className="sm:p-8">
        <PanelTitle>Dampak ke cicilan bulanan</PanelTitle>
        {change ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[change.before, change.after].map(([k, v], i) => (
                <div key={k} className="flex flex-col gap-1">
                  <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    {k} {i === 1 && change.estimated && <EstimateTag />}
                  </span>
                  <span className="text-[30px] leading-9 font-display tabular">{rupiah(v)}</span>
                </div>
              ))}
              <div className="flex flex-col gap-1">
                <span className="text-[13px] text-muted-foreground">Selisih per bulan</span>
                <span className={cn('text-[30px] leading-9 font-display tabular', change.delta > 0 && 'text-warning')}>{signedRupiah(change.delta)}</span>
              </div>
            </div>
            {fi && (
              <p className="text-[13px] leading-5 text-muted-foreground">
                Bunga tetap berakhir {dateShort(m.fixedUntil)}. Cicilan pertama dengan bunga mengambang jatuh tempo {dateShort(fi.resetDate)}. Dihitung dari proyeksi sisa pokok saat itu dan sisa tenor yang sama.
              </p>
            )}
          </>
        ) : (
          <p className="text-sm leading-[21px] text-muted-foreground">
            {!fixed
              ? `${rupiah(d.payment)} per bulan dengan bunga mengambang${d.termsEstimated ? ' (estimasi)' : ''}.`
              : fixed && m.fixedUntil && !m.estimatedFloatingRateBps
                ? 'Estimasi bunga mengambang belum diisi, jadi dampaknya belum bisa dihitung.'
                : 'Belum dapat dihitung.'}
          </p>
        )}
        {fixed && m.fixedUntil && !m.estimatedFloatingRateBps && <MoreLink to="/monitoring/setup/1?edit=rate">Isi estimasi bunga</MoreLink>}
      </Panel>
    </div>
  )
}

export function PropertyTab() {
  const { m, d, snap, setMortgage } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(params.get('edit') === '1')
  const [value, setValue] = useState(String(m.property?.estimatedValue ?? ''))
  const [asOf, setAsOf] = useState(snap.clock)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [editing, setEditing] = useState(false)
  const p = m.property ?? {}
  const hasValue = p.estimatedValue > 0
  const save = async (e) => {
    e.preventDefault()
    if (!(toMoney(value) > 0)) return setError('Isi estimasi nilai properti.')
    if (!asOf || asOf > snap.clock) return setError('Tanggal tidak boleh di masa depan.')
    setPending(true)
    try {
      setMortgage(await api.mortgages.update(m.id, { property: { estimatedValue: toMoney(value), valueAsOf: asOf, valueLater: false } }))
      toast('Nilai properti diperbarui.')
      setOpen(false)
      setParams({})
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" aria-label="Properti">
      <Panel tone="soft" className="gap-3 sm:p-8">
        <h2 className="flex items-center gap-2 text-sm font-semibold">Estimasi nilai rumah {hasValue && <EstimateTag />}</h2>
        <span className="text-[38px] leading-[1.15] font-display tabular sm:text-[52px]">{hasValue ? rupiah(p.estimatedValue) : 'Belum diisi'}</span>
        <span className="text-[13px] text-muted-foreground">{hasValue ? `Nilai diperbarui ${dateShort(p.valueAsOf)}` : 'Isi nilai rumah untuk melihat ekuitas dan rasio pinjaman.'}</span>
        <SummaryRows
          rows={[
            { k: 'Sisa pokok', v: rupiah(m.outstandingPrincipal) },
            hasValue ? { k: 'Estimasi ekuitas', v: rupiah(d.property.equity), tone: d.property.equity >= 0 ? 'ok' : 'bad' } : { k: 'Estimasi ekuitas', v: 'Belum dapat dihitung', tone: 'mute' },
            hasValue ? { k: 'Rasio pinjaman/nilai (LTV)', v: percentRatio(d.property.ltvRatio), tone: d.property.ltvRatio > 1 ? 'bad' : undefined } : { k: 'Rasio pinjaman/nilai (LTV)', v: 'Belum dapat dihitung', tone: 'mute' },
          ]}
        />
        {hasValue && d.property.equity < 0 && <Notice tone="warn">Sisa pokok lebih besar dari estimasi nilai rumah (ekuitas negatif).</Notice>}
        <p className="text-[13px] leading-5 text-muted-foreground">Nilai ini belum melalui penilaian resmi. Ekuitas juga tidak otomatis menjadi dana tunai.</p>
        <Button className="w-full justify-between" onClick={() => setOpen(true)}>
          {hasValue ? 'Perbarui nilai' : 'Isi nilai properti'}
          <PencilIcon aria-hidden />
        </Button>
      </Panel>
      <div className="flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card">
        <img src={brand.art.house} alt="" width={1400} height={467} decoding="async" className="h-[170px] w-full bg-secondary object-cover sm:h-[190px]" />
        <div className="flex flex-col gap-3 p-5 sm:p-6">
          <h2 className="text-[26px] leading-8 font-display">{p.address || 'Alamat belum diisi'}</h2>
          <span className="text-sm leading-[21px] text-muted-foreground">
            {p.type ? `${labelOf(PROPERTY_TYPES, p.type)} · LT ${p.landArea ?? '–'} m² / LB ${p.buildingArea ?? '–'} m² · ${labelOf(CERTIFICATES, p.certificateType)}` : 'Detail properti belum diisi.'}
          </span>
          {p.location ? (
            <div className="flex flex-col gap-1">
              {GEOAPIFY_KEY && <img src={staticMapUrl(p.location)} alt="Peta lokasi properti" loading="lazy" width={600} height={300} className="aspect-[2/1] w-full rounded-xl bg-muted object-cover" />}
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <a href={googleMapsUrl(p.location)} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1.5 text-sm font-bold text-link underline">
                  Buka di Google Maps
                  <ExternalLinkIcon className="size-4" aria-hidden />
                </a>
                {GEOAPIFY_KEY && (
                  <span className="text-[11px] text-muted-foreground">
                    <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer" className="underline">Powered by Geoapify</a> · ©{' '}
                    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap</a>
                  </span>
                )}
              </div>
            </div>
          ) : (
            GEOAPIFY_KEY && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-border pt-2">
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MapPinIcon className="size-4 shrink-0" aria-hidden />
                  Lokasi di peta belum ditandai.
                </span>
                <Button variant="link" size="sm" className="min-h-11" onClick={() => setEditing('location')}>
                  Tandai lokasi
                </Button>
              </div>
            )
          )}
          <Button variant="outline" size="md" className="w-full justify-between" onClick={() => setEditing(true)}>
            {p.type ? 'Edit data properti' : 'Lengkapi data properti'}
            <PencilIcon aria-hidden />
          </Button>
        </div>
      </div>
      <FormDialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setParams({}) }} title={hasValue ? 'Perbarui nilai properti' : 'Isi nilai properti'} description="Isi perkiraan nilai rumah saat ini. Ini bukan penilaian resmi.">
        <form onSubmit={save} className="flex flex-col gap-4">
          <MoneyField label="Estimasi nilai properti sekarang" placeholder="850.000.000" value={value} onChange={(x) => { setValue(x); setError('') }} />
          <DateField label="Tanggal nilai" value={asOf} onChange={setAsOf} max={snap.clock} />
          {error && <p role="alert" className="text-[13px] font-semibold text-danger">{error}</p>}
          <Button type="submit" size="md" disabled={pending} aria-busy={pending}>
            {pending && <Spinner />}
            Simpan
          </Button>
        </form>
      </FormDialog>
      {editing && (
        <PropertyDialog
          m={m}
          clock={snap.clock}
          startPicking={editing === 'location'}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setMortgage(saved)
            setEditing(false)
          }}
        />
      )}
    </section>
  )
}

const NO_YES = [
  { value: 'no', label: 'Tidak' },
  { value: 'yes', label: 'Ya' },
]
// The rest is optional (checked once typed); the value is what unlocks Peluang on Home.
const validateProperty = (v) => {
  const e = filledOnly(validatePropertyStep(v), v)
  if (!(toMoney(v.estimatedValue) > 0)) e.estimatedValue = 'Isi estimasi nilai properti.'
  return e
}

// Data properti of an active KPR, not asked in the setup. Opened from Home (Peluang) and from this tab.
export function PropertyDialog({ m, clock, onClose, onSaved, startPicking = false }) {
  const p = m.property ?? {}
  const form = useForm(
    {
      type: p.type ?? '',
      city: p.city ?? '',
      address: p.address ?? '',
      landArea: intInput(p.landArea),
      buildingArea: intInput(p.buildingArea),
      certificateType: p.certificateType ?? '',
      certificateOwner: p.certificateOwner ?? '',
      estimatedValue: moneyInput(p.estimatedValue),
      disputed: p.disputed ? 'yes' : 'no',
      location: p.location ?? null,
    },
    validateProperty,
  )
  const [picking, setPicking] = useState(startPicking)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const v = form.values
  const onSubmit = form.submit(async (y) => {
    setSaving(true)
    setError('')
    const value = toMoney(y.estimatedValue)
    try {
      const saved = await api.mortgages.update(m.id, {
        property: {
          type: y.type || null,
          city: y.city || null,
          address: y.address.trim() || null,
          landArea: toInt(y.landArea),
          buildingArea: toInt(y.buildingArea),
          certificateType: y.certificateType || null,
          certificateOwner: y.certificateOwner.trim() || null,
          estimatedValue: value,
          valueAsOf: value === p.estimatedValue ? p.valueAsOf : clock,
          valueLater: false,
          disputed: y.disputed === 'yes',
          location: y.location,
        },
      })
      toast('Data properti tersimpan.')
      onSaved(saved)
    } catch (e) {
      setError(e.message)
      setSaving(false)
    }
  })
  return (
    <FormDialog open onOpenChange={(o) => !o && !saving && onClose()} title="Data properti" description="Untuk LTV dan potensi Take Over atau Refinancing. Selain estimasi nilai, boleh dilengkapi nanti." className="max-w-[640px]">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <FormGrid>
          <SelectField label="Jenis properti" options={PROPERTY_TYPES} {...form.bind('type')} />
          <ComboboxField label="Kota / Kabupaten" options={CITIES} {...form.bind('city')} />
          <TextField label="Alamat" placeholder="Griya Asri Blok C2 No. 8" span {...form.bind('address')} />
          {GEOAPIFY_KEY && (
            <FieldShell id="property-location" label="Titik lokasi di peta" optional span labelFor={false}>
              {picking ? (
                <Suspense fallback={<Skeleton className="h-[420px] rounded-2xl" />}>
                  <LocationPicker
                    value={v.location}
                    city={v.city}
                    onPick={(point) => {
                      form.set('location', point)
                      setPicking(false)
                    }}
                    onCancel={() => setPicking(false)}
                  />
                </Suspense>
              ) : v.location ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-field py-1.5 pr-1.5 pl-[18px]">
                  <MapPinIcon className="size-4 shrink-0 text-primary" aria-hidden />
                  <span className="mr-auto text-[15px] font-medium tabular">{pointLabel(v.location)}</span>
                  <Button variant="ghost" size="sm" onClick={() => setPicking(true)}>
                    Ubah
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => form.set('location', null)}>
                    Hapus
                  </Button>
                </div>
              ) : (
                <Button variant="outline" size="md" className="self-start" onClick={() => setPicking(true)}>
                  <MapPinIcon aria-hidden />
                  Tandai di peta
                </Button>
              )}
            </FieldShell>
          )}
          <NumberField label="Luas tanah" suffix="m²" {...form.bind('landArea')} />
          <NumberField label="Luas bangunan" suffix="m²" {...form.bind('buildingArea')} />
          <SelectField label="Status sertifikat" options={CERTIFICATES} {...form.bind('certificateType')} />
          <TextField label="Nama pemilik sertifikat" {...form.bind('certificateOwner')} />
          <MoneyField label="Estimasi nilai saat ini" required span hint="Nilai ini bukan appraisal resmi. Bank akan menilai ulang." {...form.bind('estimatedValue')} />
          <RadioCards label="Sedang bersengketa?" variant="pill" span options={NO_YES} {...form.bind('disputed')} />
        </FormGrid>
        {v.disputed === 'yes' && <Notice tone="warn" role="note">Beberapa produk pinjaman mungkin memerlukan pemeriksaan manual. Pemantauan KPR tetap berjalan.</Notice>}
        {error && <Notice tone="bad" role="alert">{error}</Notice>}
        <Button type="submit" disabled={saving} aria-busy={saving}>
          {saving && <Spinner />}
          {saving ? 'Menyimpan…' : 'Simpan data properti'}
        </Button>
      </form>
    </FormDialog>
  )
}
