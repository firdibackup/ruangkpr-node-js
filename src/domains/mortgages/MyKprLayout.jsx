import { useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowRightIcon, CircleCheckIcon, CircleIcon } from 'lucide-react'
import { Tabs as TabsPrimitive } from 'radix-ui'
import { brand } from '@/brand/brand'
import { api } from '@/data/api'
import { useResource } from '@/lib/hooks'
import { dateShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/AppShell'
import { PageTour } from '@/components/shared/PageTour'
import { ConfirmDialog } from '@/components/shared/dialogs'
import { ErrorPanel, Panel, PageSkeleton } from '@/components/shared/ui'
import { activeApplication } from '@/domains/home/selectHomeState'
import { KprSwitch } from '@/domains/applications/KprSwitch'
import { deriveMortgage } from './derive'
import { SETUP_STEPS, setupStepOf } from './setupMeta'

export function MyKprResolver() {
  const navigate = useNavigate()
  const { data: snap, error, reload } = useResource(() => api.dashboard.getSnapshot())
  const [confirm, setConfirm] = useState(false)
  if (!snap) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />
  if (activeApplication(snap.applications)) return <Navigate to="/my-kpr/application" replace />
  if (snap.mortgages.some((m) => m.status === 'active')) return <Navigate to="/my-kpr/overview" replace />
  const draft = snap.mortgages.find((m) => m.status === 'draft')
  const draftStep = draft ? setupStepOf(draft) : null

  return (
    <>
      <PageHeader title="KPR Saya" subtitle={draft ? 'Pengaturan KPR kamu belum selesai.' : 'Belum ada pengajuan atau KPR yang dipantau.'} />
      {draft ? (
        <Panel className="max-w-[720px] gap-5 sm:p-7">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[26px] leading-8 font-display">Lanjutkan pengaturan KPR kamu</h2>
            <p className="text-[13px] text-muted-foreground">Terakhir disimpan {dateShort(draft.updatedAt ?? draft.createdAt)}</p>
          </div>
          <ol className="flex flex-col gap-1">
            {SETUP_STEPS.map((label, i) => {
              const n = i + 1
              const state = n < draftStep ? 'done' : n === draftStep ? 'current' : 'todo'
              return (
                <li key={label} aria-current={state === 'current' ? 'step' : undefined} className={cn('flex items-center gap-3 rounded-xl px-3.5 py-3', state === 'current' && 'bg-secondary')}>
                  {state === 'done' ? <CircleCheckIcon className="size-5 text-success" aria-hidden /> : <CircleIcon className={cn('size-5', state === 'current' ? 'text-primary' : 'text-muted-foreground')} aria-hidden />}
                  <span className={cn('flex-1 text-sm', state === 'current' ? 'font-extrabold' : 'font-semibold', state === 'todo' && 'text-muted-foreground')}>{label}</span>
                  <span className="text-xs font-bold text-muted-foreground">{state === 'done' ? 'Selesai' : state === 'current' ? 'Posisi kamu sekarang' : 'Belum'}</span>
                </li>
              )
            })}
          </ol>
          <div className="flex flex-wrap gap-3">
            <Button size="md" onClick={() => navigate(`/monitoring/setup/${draftStep}`)}>
              Lanjutkan pengaturan
              <ArrowRightIcon aria-hidden />
            </Button>
            <Button size="md" variant="destructive-soft" onClick={() => setConfirm(true)}>
              Hapus data
            </Button>
          </div>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title="Hapus data pengaturan KPR?"
            body="Data KPR yang sudah kamu isi akan dihapus permanen."
            confirmLabel="Hapus data"
            onConfirm={async () => {
              await api.mortgages.deleteDraft(draft.id)
              toast('Data pengaturan KPR dihapus.')
              reload()
            }}
          />
        </Panel>
      ) : (
        <section className="flex flex-col overflow-hidden rounded-card bg-secondary">
          <img src={brand.art.house} alt="" width={1400} height={467} decoding="async" className="h-[180px] w-full object-cover object-center sm:h-[260px]" />
          <div className="flex flex-col items-start gap-3 p-5 sm:p-8">
            <h2 className="text-[28px] leading-9 font-display sm:text-[32px]">Belum ada KPR atau pengajuan</h2>
            <p className="max-w-[520px] text-sm leading-[22px] text-muted-foreground">Tambahkan KPR yang sudah berjalan untuk dipantau, atau pilih produk di Beranda untuk mulai mengajukan.</p>
            <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button asChild size="md">
                <Link to="/monitoring/intro">
                  Pantau KPR saya
                  <ArrowRightIcon aria-hidden />
                </Link>
              </Button>
              <Button asChild size="md" variant="outline">
                <Link to="/">Mulai pengajuan</Link>
              </Button>
            </div>
          </div>
        </section>
      )}
    </>
  )
}

const TABS = [
  ['overview', 'Ringkasan'],
  ['payment', 'Pembayaran'],
  ['rate', 'Bunga'],
  ['property', 'Properti'],
]

// Local tabs Overview/Payment/Rate/Property (PRD §12.1) — no new sidebar items.
export function MyKprLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { data: snap, error, reload, setData } = useResource(() => api.dashboard.getSnapshot())
  const tab = pathname.split('/')[2] ?? 'overview'
  if (!snap) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />
  const m = snap.mortgages.find((x) => x.status === 'active')
  if (!m) return <Navigate to="/my-kpr" replace />
  const d = deriveMortgage(m, snap.clock)
  const setMortgage = (next) => setData((s) => ({ ...s, mortgages: s.mortgages.map((x) => (x.id === next.id ? next : x)) }))
  const hasApp = !!activeApplication(snap.applications)

  return (
    <>
      <PageHeader title="KPR Saya" subtitle={`${m.bankName} · KPR ${m.scheme === 'sharia' ? 'Syariah' : 'Konvensional'}`} actions={<PageTour id="my-kpr" seen={snap.toursSeen} />} />
      {hasApp && <KprSwitch current="mortgage" />}
      <TabsPrimitive.Root value={tab} onValueChange={(v) => navigate(`/my-kpr/${v}`)} className="flex flex-col gap-5">
        <TabsPrimitive.List aria-label="Detail KPR" className="relative grid w-full grid-cols-[auto_auto_auto_auto] gap-0.5 rounded-xl border border-border bg-card p-1 sm:flex sm:gap-1">
          {TABS.map(([k, label]) => (
            <TabsPrimitive.Trigger key={k} value={k} data-tour={`tab-${k}`} className="h-11 rounded-lg px-1 text-[13px] font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-secondary data-[state=active]:font-bold data-[state=active]:text-primary sm:px-5 sm:text-sm">
              {label}
            </TabsPrimitive.Trigger>
          ))}
        </TabsPrimitive.List>
        <TabsPrimitive.Content value={tab} className="outline-none">
          <Outlet context={{ m, d, snap, setMortgage, reload }} />
        </TabsPrimitive.Content>
      </TabsPrimitive.Root>
    </>
  )
}
