import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightIcon, BellIcon, CheckCheckIcon, CircleCheckIcon, FileTextIcon, TriangleAlertIcon, WalletIcon } from 'lucide-react'
import { api } from '@/data/api'
import { useResource } from '@/lib/hooks'
import { dateLong } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/AppShell'
import { EmptyState, ErrorPanel, Panel, Skeleton } from '@/components/shared/ui'

const FILTERS = [
  ['all', 'Semua', () => true],
  ['application', 'Pengajuan', (a) => a.category === 'application'],
  ['payment', 'Pembayaran', (a) => a.category === 'payment'],
  ['reminder', 'Pengingat', (a) => ['reminder', 'warning', 'mortgage'].includes(a.category)],
]
const ICON = {
  application: FileTextIcon,
  payment: CircleCheckIcon,
  reminder: BellIcon,
  warning: TriangleAlertIcon,
  mortgage: WalletIcon,
}

function groupLabel(date, clock) {
  if (date === clock) return 'Hari ini'
  const d = new Date(`${clock}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return date === d.toISOString().slice(0, 10) ? 'Kemarin' : dateLong(date)
}

// Activity is history (doc 02 ACT-01); reminder settings live in Profile, not here.
export function ActivityPage() {
  const { data, error, loading, reload, setData } = useResource(() => Promise.all([api.activities.list(), api.dashboard.getSnapshot()]).then(([items, snap]) => ({ items, clock: snap.clock })))
  const [filter, setFilter] = useState('all')
  const items = data?.items ?? []
  const unread = items.filter((a) => !a.readAt).length
  const shown = items.filter(FILTERS.find((f) => f[0] === filter)[2])
  const groups = shown.reduce((acc, a) => {
    const key = groupLabel(a.occurredAt.slice(0, 10), data.clock)
    ;(acc[key] ??= []).push(a)
    return acc
  }, {})

  const markRead = async (a) => {
    if (a.readAt) return
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === a.id ? { ...x, readAt: 'now' } : x)) }))
    try {
      await api.activities.markRead(a.id)
    } catch {
      setData((d) => ({ ...d, items: d.items.map((x) => (x.id === a.id ? { ...x, readAt: null } : x)) }))
    }
  }
  const markAll = async () => {
    await api.activities.markAllRead()
    reload()
  }

  return (
    <>
      <PageHeader title="Aktivitas" subtitle="Status pengajuan, pengingat, dan riwayat KPR." actions={unread > 0 && <Button variant="outline" size="sm" onClick={markAll}>Tandai semua dibaca<CheckCheckIcon aria-hidden /></Button>} />
      {!data && loading && (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Memuat aktivitas">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      )}
      {!data && error && <ErrorPanel onRetry={reload} />}
      {data && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter aktivitas">
            {FILTERS.map(([k, label, fn]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cn('h-11 rounded-md border px-4 text-[13px] font-bold', filter === k ? 'border-transparent bg-secondary text-primary' : 'border-border bg-card text-muted-foreground hover:border-primary hover:text-primary')}>
                {label} · {items.filter(fn).length}
              </button>
            ))}
          </div>
          {!shown.length ? (
            <EmptyState icon={BellIcon} title="Belum ada aktivitas">
              Status pengajuan, pengingat pembayaran, dan peringatan bunga akan muncul di sini.
            </EmptyState>
          ) : (
            <Panel as="div" className="gap-7 sm:p-7">
              {Object.entries(groups).map(([label, list]) => (
                <section key={label} className="flex flex-col gap-3">
                  <h2 className="text-2xl leading-8 font-display">{label}</h2>
                  <ul className="flex flex-col gap-1">
                    {list.map((a) => {
                      const Icon = ICON[a.category] ?? BellIcon
                      return (
                        <li key={a.id} className={cn('flex gap-3.5 px-1 pt-4 pb-2', a.readAt ? 'border-t border-border' : '-mx-2 rounded-xl bg-opp-mute px-3 sm:-mx-3 sm:px-4')}>
                          <Icon className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
                          <div className="flex min-w-0 flex-1 flex-col gap-1 pb-2">
                            <span className="text-[15px] leading-[22px] font-bold">
                              {a.title}
                              {!a.readAt && <span className="sr-only"> (belum dibaca)</span>}
                            </span>
                            <span className="text-sm leading-[21px] text-muted-foreground">{a.body}</span>
                            {(a.action || !a.readAt) && (
                              <span className="-mb-2 flex flex-wrap items-center gap-x-5">
                                {a.action && (
                                  <Link to={a.action.route} onClick={() => markRead(a)} className="flex min-h-11 items-center gap-1.5 text-sm font-bold text-link underline-offset-4 hover:underline">
                                    {a.action.label}
                                    <ArrowRightIcon className="size-4 shrink-0" aria-hidden />
                                  </Link>
                                )}
                                {!a.readAt && (
                                  <button type="button" onClick={() => markRead(a)} className="min-h-11 text-[13px] font-semibold text-muted-foreground underline-offset-4 hover:underline">
                                    Tandai dibaca
                                  </button>
                                )}
                              </span>
                            )}
                          </div>
                          {!a.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-cta" aria-hidden />}
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
            </Panel>
          )}
        </>
      )}
    </>
  )
}
