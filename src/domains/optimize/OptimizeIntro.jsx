import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckIcon, ClockIcon, CloudCheckIcon, ShieldCheckIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { brand } from '@/brand/brand'
import { Chip, ErrorPanel, Notice, PageSkeleton, Panel } from '@/components/shared/ui'
import { productName, resumePath } from '@/domains/applications/meta'
import { OptimizeHeader, useOptimize } from './shared'

export function OptimizeIntro() {
  const [params] = useSearchParams()
  const mode = params.get('mode') === 'topup' ? 'topup' : 'takeover'
  const navigate = useNavigate()
  const { snap, app, otherApp, error, reload } = useOptimize()
  if (!snap) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />
  const activeMortgage = snap.mortgages.find((m) => m.status === 'active')
  // The draft is created by saving Data pribadi, so backing out of it leaves nothing behind.
  const start = () => navigate(`/optimize/1?mode=${mode}`)

  return (
    <>
      <OptimizeHeader title="Take Over & Top-up" subtitle="Pindah KPR ke bank lain, dengan atau tanpa dana tambahan." back="/" />
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <Panel className="gap-6 sm:p-8">
          <Chip tone="info">
            {mode === 'topup' ? 'Refinancing + Top-up' : 'Take Over KPR'}
          </Chip>
          <div className="flex flex-col gap-2.5">
            <h2 className="text-[32px] leading-10 font-display text-balance">Pindahkan KPR ke bank yang lebih sesuai</h2>
            <p className="max-w-[560px] text-[15px] leading-6 text-muted-foreground">Bandingkan KPR sekarang dengan program bank baru memakai biaya total dan break-even, bukan hanya bunga promo. Kamu juga bisa menambah dana (Top-up) dari nilai rumah. Hasilnya estimasi, tetap tergantung appraisal dan kelayakan.</p>
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-bold">Yang perlu disiapkan</h3>
            {['Data KPR saat ini', 'Data properti', 'Data penghasilan dan cicilan lain', 'Dokumen KPR lama'].map((t) => (
              <span key={t} className="flex items-center gap-2.5 text-sm font-semibold">
                <span className="flex size-6 items-center justify-center rounded-full bg-success-bg text-success" aria-hidden>
                  <CheckIcon className="size-3.5" strokeWidth={3} />
                </span>
                {t}
              </span>
            ))}
          </div>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 border-t border-border pt-5 sm:grid-cols-2">
            {[
              ['Tanpa dana tambahan', 'Cari bunga, cicilan, atau tenor baru.'],
              ['Dengan Top-up', 'Lunasi KPR lama dan terima dana tambahan.'],
            ].map(([t, dsc]) => (
              <div key={t} className="flex flex-col gap-1">
                <dt className="text-sm font-bold">{t}</dt>
                <dd className="text-[13px] leading-5 text-muted-foreground">{dsc}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-[18px] text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <ClockIcon className="size-[15px]" aria-hidden />
              Estimasi pengisian 10–15 menit
            </span>
            <span className="flex items-center gap-1.5">
              <CloudCheckIcon className="size-[15px]" aria-hidden />
              Data dapat dilanjutkan nanti
            </span>
          </div>
          {otherApp ? (
            <Notice tone="warn" title="Masih ada pengajuan lain" action={<Link className="text-[13px] font-bold text-primary underline" to={otherApp.status === 'draft' ? resumePath(otherApp) : '/my-kpr/application'}>Buka {productName(otherApp)}</Link>}>
              MVP mendukung satu pengajuan aktif. Selesaikan atau hapus pengajuan {productName(otherApp)} dulu.
            </Notice>
          ) : app ? (
            app.status === 'draft' ? (
              <Button className="w-fit" onClick={() => navigate(resumePath(app))}>
                Lanjutkan pengajuan {productName(app)}
              </Button>
            ) : (
              <Navigate to="/my-kpr/application" replace />
            )
          ) : activeMortgage ? (
            <Notice tone="info" title="KPR kamu sudah dipantau" action={<Button size="xs" onClick={() => navigate(`/optimize/start?mode=${mode}`)}>Simulasi dari KPR aktif</Button>}>
              Kami bisa langsung memakai data {activeMortgage.bankName} tanpa mengisi ulang data KPR lama.
            </Notice>
          ) : (
            <Button className="w-fit" onClick={start}>
              Mulai
            </Button>
          )}
        </Panel>
        <Panel tone="soft" className="hidden gap-0 overflow-hidden p-0 sm:p-0 lg:flex">
          <img src={brand.art.takeover} alt="" width={1400} height={467} decoding="async" className="min-h-[320px] w-full flex-1 object-cover object-[47%_50%]" />
          <p className="flex items-start gap-2.5 p-6 text-sm leading-[21px]">
            <ShieldCheckIcon className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
            Data tidak dikirim ke bank sebelum kamu memilih satu program, memberi persetujuan, dan menekan Submit.
          </p>
        </Panel>
      </div>
    </>
  )
}
