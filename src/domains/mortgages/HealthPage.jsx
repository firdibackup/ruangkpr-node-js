import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRightIcon } from 'lucide-react'
import { api } from '@/data/api'
import { useResource } from '@/lib/hooks'
import { percentProgress, percentRatio, rupiah, rupiahShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/AppShell'
import { Chip, Disclaimer, ErrorPanel, InfoTip, Panel, PageSkeleton, PanelTitle } from '@/components/shared/ui'
import { HEALTH_ABOUT, HEALTH_SENTENCE, HealthRing, healthMissing } from '@/domains/home/dashboardWidgets'
import { HEALTH_V1, deriveMortgage } from './derive'
import { PropertyDialog } from './MyKprTabs'
import { progressGap } from './setupMeta'

const MEANING = {
  ok: 'Secara umum KPR kamu aman.',
  warn: 'Belum berisiko, tapi ada yang perlu dipantau.',
  bad: 'Ada yang membebani KPR kamu dan perlu segera ditangani.',
}
const MEASURES = {
  dti: 'Total cicilan bulanan (KPR dan cicilan lain) dibanding penghasilan. Makin kecil, makin ringan.',
  ltv: 'Sisa pokok dibanding estimasi nilai rumah. Makin kecil, makin besar ekuitas kamu.',
  rate: 'Seberapa dekat KPR kamu ke bunga mengambang, yang biasanya membuat cicilan naik.',
  progress: 'Porsi pokok pinjaman yang sudah lunas, bukan jumlah bulan yang sudah berjalan.',
}
const pct = (bps) => percentRatio(bps / 10_000, 0)
const sign = (n) => (n > 0 ? '+' : '')

// Bands of the published formula, best score first, marking the one the user falls in (same rule as healthScore).
function bandRows(key, p, d) {
  const rows = (steps, value, fmt, scale = 1) =>
    steps.map((s, i) => ({
      range: s.upTo === null ? `> ${fmt(steps[i - 1].upTo)}` : `≤ ${fmt(s.upTo)}`,
      score: s.score,
      mine: value != null && i === steps.findIndex((t) => t.upTo === null || value <= t.upTo / scale),
    }))
  if (key === 'dti') return rows(p.dti, d.dti?.dtiRatio, pct, 10_000)
  if (key === 'ltv') return rows(p.ltv, d.property?.ltvRatio, pct, 10_000)
  if (key !== 'rate') return null
  const days = d.mode === 'normal' || d.mode === 'warning' ? (d.daysUntilFixedEnd ?? Infinity) : null
  const fixed = rows(p.rate.fixedDays, days, (n) => `${n} hari`).map((r) => ({ ...r, range: `Bunga tetap berakhir ${r.range} lagi` }))
  return [...fixed.reverse(), { range: 'Sudah mengambang', score: p.rate.floating, mine: d.mode === 'floating' }]
}

function componentHint(key, p, rows) {
  const better = rows?.[rows.findIndex((r) => r.mine) - 1]
  if (key === 'dti') return better && `Skor naik ke ${better.score} bila rasio cicilan turun ke ${better.range}.`
  if (key === 'ltv') return better && `Skor naik ke ${better.score} bila LTV turun ke ${better.range}, misalnya lewat pelunasan sebagian.`
  if (key === 'rate') return 'Skor turun saat masa bunga tetap mendekati akhir. Bandingkan pilihan sebelum bunga mengambang.'
  return `Skor = ${p.progress.base} + ${p.progress.perPaid} × porsi pokok lunas, maksimal 100.`
}

export function HealthPage() {
  const navigate = useNavigate()
  const { data, error, reload } = useResource(() => api.dashboard.getSnapshot())
  const [askProperty, setAskProperty] = useState(false)
  if (!data) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />
  const m = data.mortgages.find((x) => x.status === 'active')
  if (!m) return <Navigate to="/my-kpr" replace />
  const d = deriveMortgage(m, data.clock, data.config.health)
  const p = (data.config.health ?? HEALTH_V1).params
  // Locked until penghasilan is filled; Home asks for it.
  if (!(d.income > 0)) return <Navigate to="/" replace />
  const h = d.health
  const weakest = h.components.filter((c) => c.score !== null).sort((a, b) => a.score - b.score)[0]
  const counted = h.components.filter((c) => c.score !== null && p.weights[c.key] > 0)
  const levels = [
    { tone: 'bad', label: `0–${p.labels.attention - 1} Berisiko` },
    { tone: 'warn', label: `${p.labels.attention}–${p.labels.healthy - 1} Perlu perhatian` },
    { tone: 'ok', label: `${p.labels.healthy}–100 Sehat` },
  ]
  const fi = d.floatingImpact
  // One "Lengkapi" action per component that cannot be scored yet; the property value opens the same pop-up as Home.
  const complete = {
    ltv: { label: 'Isi nilai properti', onClick: () => setAskProperty(true) },
    rate: { label: 'Isi jenis bunga', to: '/monitoring/setup/1?edit=mykpr' },
    progress: progressGap(m, 'mykpr'),
  }
  const evidence = {
    dti: d.dti ? `Rasio cicilan ${percentRatio(d.dti.dtiRatio)} dari penghasilan` : 'Penghasilan belum diisi',
    ltv: d.property ? `LTV ${percentRatio(d.property.ltvRatio)} (sisa pokok ÷ estimasi nilai rumah)` : 'Nilai properti belum diisi',
    rate: d.mode == null ? 'Jenis bunga belum diketahui' : d.mode === 'floating' ? 'Bunga mengambang aktif' : d.daysUntilFixedEnd != null ? `Bunga tetap berakhir ${d.daysUntilFixedEnd} hari lagi` : 'Tanggal akhir bunga tetap belum diisi',
    progress: d.paidRatio == null ? 'Progres pelunasan belum diketahui' : `${percentProgress(d.paidRatio)} pokok sudah lunas`,
  }
  const todo = [
    d.mode === 'warning' && d.floatingImpact && `Siapkan kenaikan cicilan sekitar ${rupiah(d.floatingImpact.monthlyDelta)}/bln setelah bunga tetap berakhir (estimasi).`,
    (d.mode === 'warning' || d.mode === 'floating') && 'Bandingkan Take Over atau negosiasi bunga dengan bank kamu.',
    d.dti && d.dti.dtiRatio > 0.35 && 'Rasio cicilan di atas 35%: hindari utang baru dan pertimbangkan tenor atau opsi lain.',
    !d.property && 'Lengkapi nilai properti untuk menghitung ekuitas dan LTV.',
  ].filter(Boolean)

  return (
    <>
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2.5">
            KPR Health
            <InfoTip label="Tentang KPR Health">{HEALTH_ABOUT}</InfoTip>
          </span>
        }
        subtitle="Pahami faktor yang memengaruhi kesehatan KPR kamu."
        back="/"
      />
      <Panel tone="ink" className="gap-6 sm:flex-row sm:items-center sm:gap-10 sm:p-9">
        {h.score == null ? (
          <p className="text-[28px] leading-[1.2] font-display">Lengkapi data di bawah untuk melihat KPR Health.</p>
        ) : (
          <>
            <div className="flex shrink-0 items-center gap-5 sm:flex-col sm:gap-4">
              <HealthRing health={h} size={132} ink />
              <Chip tone={h.tone === 'ok' ? 'info' : 'warn'}>{h.label}</Chip>
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <p className="max-w-[24ch] text-[28px] leading-[1.15] font-display text-pretty sm:text-[36px]">{h.tone === 'ok' ? 'Kondisi KPR kamu sehat.' : HEALTH_SENTENCE[weakest?.key]}</p>
              <p className="max-w-[60ch] text-sm leading-[21px]">
                Skor ini merangkum {counted.length} indikator dari data KPR yang kamu masukkan. {MEANING[h.tone]}
                {h.partial && ` Skor sementara: lengkapi ${healthMissing(h)} agar penilaiannya utuh.`}
              </p>
              <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]" aria-label="Rentang skor">
                {levels.map((l) => (
                  <li key={l.tone} className={l.tone === h.tone ? 'font-bold text-secondary underline decoration-2 underline-offset-4' : undefined}>
                    {l.label}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </Panel>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel className="gap-2">
          <PanelTitle>Yang memengaruhi skor</PanelTitle>
          <ul className="flex flex-col">
            {h.components.map((c) => {
              const rows = bandRows(c.key, p, d)
              const hint = componentHint(c.key, p, rows)
              return (
                <li key={c.key} className="flex flex-col gap-0.5 border-b border-border py-3 last:border-b-0">
                  <div className="flex items-center justify-between gap-3 text-[15px] font-bold">
                    <span className="flex items-center gap-1">
                      {c.name}
                      <InfoTip label={`Cara menghitung ${c.name}`}>
                        <p>{MEASURES[c.key]}</p>
                        {rows && (
                          <ul className="mt-2.5 flex flex-col" aria-label="Rentang skor">
                            {rows.map((r) => (
                              <li key={r.range} className={cn('-mx-2 flex justify-between gap-3 rounded-lg px-2 py-1', r.mine && 'bg-muted font-extrabold')}>
                                <span>{r.range}</span>
                                <span className="tabular">{r.mine ? `${r.score} · kamu` : r.score}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {hint && <p className="mt-2.5 text-muted-foreground">{hint}</p>}
                      </InfoTip>
                    </span>
                    {c.score !== null ? (
                      <Chip tone={c.tone === 'ok' ? 'info' : 'warn'} className="tabular">{c.score} / 100</Chip>
                    ) : complete[c.key].to ? (
                      <Button asChild variant="outline" size="sm">
                        <Link to={complete[c.key].to}>{complete[c.key].label}</Link>
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" onClick={complete[c.key].onClick}>
                        {complete[c.key].label}
                      </Button>
                    )}
                  </div>
                  <span className="text-[13px] text-muted-foreground">{evidence[c.key]}</span>
                  {c.key === 'rate' && fi && (
                    <span className="text-[13px] text-muted-foreground">
                      {`Cicilan ${rupiahShort(fi.currentPayment)} → estimasi ${rupiahShort(fi.estimatedNextPayment)} setelah bunga tetap (${sign(fi.monthlyDelta)}${rupiahShort(fi.monthlyDelta)}/bln, ${sign(fi.relativeDelta)}${percentRatio(fi.relativeDelta)})`}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
          <Disclaimer>Dihitung dengan formula KPR Health versi {h.version}. Bobot final menunggu validasi produk.</Disclaimer>
        </Panel>
        <Panel tone="mint">
          <PanelTitle>Yang bisa kamu lakukan</PanelTitle>
          {todo.length ? (
            <ul className="flex flex-col gap-3 text-sm leading-[21px]">
              {todo.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-[21px]">Tidak ada yang mendesak. Tetap bayar tepat waktu.</p>
          )}
          <Button variant="ink" size="md" className="w-fit" onClick={() => navigate('/explore')}>
            Lihat pilihan
            <ArrowRightIcon aria-hidden />
          </Button>
        </Panel>
      </div>
      <Disclaimer>Skor ini memberi gambaran tentang pinjamanmu. Persetujuan tetap mengikuti penilaian bank.</Disclaimer>
      {askProperty && (
        <PropertyDialog
          m={m}
          clock={data.clock}
          onClose={() => setAskProperty(false)}
          onSaved={() => {
            setAskProperty(false)
            reload()
          }}
        />
      )}
    </>
  )
}
