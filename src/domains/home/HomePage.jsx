import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  CircleXIcon,
  ClockIcon,
  CloudCheckIcon,
  FilePenLineIcon,
  SlidersHorizontalIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { api } from "@/data/api";
import { useResource } from "@/lib/hooks";
import { dateShort, firstName, rupiah, tenorLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { brand } from "@/brand/brand";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/AppShell";
import { PageTour } from "@/components/shared/PageTour";
import {
  ConfirmDialog,
  SuccessDialog,
} from "@/components/shared/dialogs";
import { StatusStepper } from "@/components/shared/progress";
import {
  BankMark,
  Chip,
  ErrorPanel,
  HeroCard,
  MoreLink,
  Panel,
  PanelTitle,
  PageSkeleton,
  ProgressBar,
  SummaryRows,
} from "@/components/shared/ui";
import { PendingDocs, StageNoteCard } from "@/domains/applications/ApplicationTracker";
import { CancelApplicationDialog } from "@/domains/applications/CancelApplicationDialog";
import { RejectedActions } from "@/domains/applications/RejectedActions";
import {
  draftProgress,
  productName,
  resumePath,
  trackerSteps,
} from "@/domains/applications/meta";
import { deriveMortgage } from "@/domains/mortgages/derive";
import {
  SETUP_PERCENT,
  SETUP_STEPS,
  setupStepOf,
} from "@/domains/mortgages/setupMeta";
import { MonitoringDashboard } from "./MonitoringDashboard";
import { selectHomeState } from "./selectHomeState";

const SUBTITLE = {
  fresh: "Mulai dari KPR yang sudah berjalan, atau rencanakan langkah pertama.",
  application_draft: "Pengajuan kamu tersimpan. Lanjutkan kapan saja.",
  application_in_process: "Ini kabar pengajuan KPR kamu hari ini.",
  application_rejected: "Ada kabar dari bank soal pengajuan kamu.",
  mortgage_setup_draft: "Pengaturan KPR kamu tersimpan sebagai draft.",
};

export function HomePage() {
  const { state: navState } = useLocation();
  const navigate = useNavigate();
  const {
    data: snap,
    error,
    loading,
    reload,
  } = useResource(() => api.dashboard.getSnapshot());
  const [arranging, setArranging] = useState(false);
  const name = firstName(snap?.user?.name);

  if (!snap) {
    return (
      <>
        <PageHeader title={name ? `Halo, ${name}.` : "Halo."} />
        {error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />}
      </>
    );
  }

  const home = selectHomeState(snap, snap.clock);
  const app = home.application;
  const active = home.activeMortgage;
  const derived = active
    ? deriveMortgage(active, snap.clock, snap.config.health)
    : null;
  const subtitle = 
    SUBTITLE[home.state] ??
    "Ringkasan cicilan, sisa pokok, dan langkah berikutnya.";
  const board = active && !app;
  const emptyBoard = snap.dashboardLayout?.length === 0;
  const tour =
    home.state === "fresh"
      ? "home-fresh"
      : board
        ? arranging
          ? "home-arrange"
          : "home-dashboard"
        : null;

  return (
    <>
      <PageHeader
        title={`Halo, ${name}.`}
        subtitle={subtitle}
        actions={
          <>
            {tour && (
              // Never over the wizard's success dialog, or the widget gallery an empty board opens.
              <PageTour
                id={tour}
                seen={snap.toursSeen}
                ready={!navState?.success && !emptyBoard}
              />
            )}
            {board && !arranging && !emptyBoard && (
              <Button
                variant="neutral"
                size="sm"
                data-tour="arrange-dashboard"
                onClick={() => setArranging(true)}
              >
                Atur dashboard
                <SlidersHorizontalIcon aria-hidden />
              </Button>
            )}
          </>
        }
      />
      {error && (
        <ErrorPanel
          title="Data mungkin belum terbaru."
          message={error.message}
          onRetry={reload}
          className="py-6"
        />
      )}
      {loading && (
        <span className="sr-only" role="status">
          Memuat ulang…
        </span>
      )}

      {home.state === "application_rejected" && <RejectedHero app={app} />}
      {home.state === "application_in_process" && (
        <InProcessSection app={app} />
      )}
      {home.state === "application_draft" && (
        <DraftHero app={app} onDeleted={reload} />
      )}
      {home.state === "mortgage_setup_draft" && (
        <MortgageDraftHero mortgage={home.mortgage} onDeleted={reload} />
      )}
      {home.state === "fresh" && (
        <>
          <MonitoringEntry />
          <FreshProducts />
        </>
      )}

      {active && (app || home.state === "mortgage_setup_draft") ? (
        <ActiveMortgageMini
          mortgage={active}
          derived={derived}
          takeover={app?.productType === "takeover"}
        />
      ) : null}
      {active && !app && (
        <MonitoringDashboard
          mortgage={active}
          derived={derived}
          snap={snap}
          clock={snap.clock}
          layout={snap.dashboardLayout}
          arranging={arranging}
          onArrangingChange={setArranging}
          onChanged={reload}
        />
      )}

      {!active && home.state !== "application_in_process" && <HowItWorks />}
      {!active && <Insights />}

      {navState?.success && (
        <FlowSuccess
          success={navState.success}
          applications={snap.applications}
          onClose={() => navigate(".", { replace: true, state: null })}
        />
      )}
    </>
  );
}

// Shown once after a wizard finishes (wizards navigate to "/" with `state.success`).
function FlowSuccess({ success, applications, onClose }) {
  if (success.appId) {
    const app = applications.find((a) => a.id === success.appId);
    if (!app) return null;
    return (
      <SuccessDialog
        title="Pengajuan berhasil dikirim"
        body={
          <>
            {productName(app)} ke {app.selection.bankName}. Tahap berikutnya:{" "}
            <b>verifikasi dokumen</b>. Kami kabari lewat Aktivitas dan email.
          </>
        }
        onClose={onClose}
      />
    );
  }
  return (
    <SuccessDialog
      title="Pemantauan KPR aktif"
      body={
        success.scheduled
          ? `Pengingat pertama sudah dijadwalkan (${success.scheduled} pengingat terjadwal).`
          : "Data KPR kamu tersimpan. Atur pengingat kapan saja di Profil."
      }
      onClose={onClose}
    >
      <p className="text-xs text-muted-foreground">
        Tidak ada pengajuan yang dibuat dan tidak ada data yang dikirim ke bank.
      </p>
    </SuccessDialog>
  );
}

const PRODUCTS = [
  {
    name: "KPR baru",
    desc: "Beli rumah baru atau rumah bekas.",
    art: brand.art.newLoan,
    to: "/apply/primary/1",
  },
  {
    name: "Take Over",
    desc: "Bandingkan opsi pindah KPR ke bank lain.",
    art: brand.art.move,
    to: "/optimize/intro",
  },
  {
    name: "Refinancing + Top-up",
    desc: "Pindah KPR dan ajukan dana tambahan.",
    art: brand.art.topup,
    to: "/optimize/intro?mode=topup",
  },
];

function FreshProducts() {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="products-title">
      <h2
        id="products-title"
        className="text-[28px] leading-9 font-display sm:text-[32px] sm:leading-10"
      >
        Mulai pengajuan
      </h2>
      <ul
        data-tour="products"
        className="grid grid-cols-1 gap-5 md:grid-cols-3"
        aria-label="Produk KPR"
      >
        {PRODUCTS.map((p) => (
          <li key={p.name} className="flex">
            <Link
              to={p.to}
              className="flex flex-1 flex-col overflow-hidden rounded-card bg-card shadow-card transition-shadow hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <img
                src={p.art}
                alt=""
                decoding="async"
                className="h-[116px] w-full bg-muted object-cover sm:h-[124px]"
              />
              <span className="flex flex-1 flex-col gap-1.5 p-5">
                <span className="text-2xl leading-8 font-display">
                  {p.name}
                </span>
                <span className="flex flex-1 items-end justify-between gap-4 text-sm leading-[21px] text-muted-foreground">
                  <span className="self-start">{p.desc}</span>
                  <ArrowUpRightIcon
                    className="size-5 shrink-0 text-link"
                    aria-hidden
                  />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Sits above the products so people who already have a KPR see their path first.
function MonitoringEntry() {
  return (
    <Panel
      tone="mint"
      data-tour="monitoring-entry"
      className="gap-6 sm:flex-row sm:items-center sm:justify-between sm:p-9"
    >
      <div className="flex max-w-[440px] flex-col gap-4">
        <h2 className="text-[32px] leading-10 font-display sm:text-[46px] sm:leading-[52px]">
          Sudah punya KPR?
        </h2>
        <p className="text-sm leading-[22px] text-muted-foreground sm:text-base sm:leading-6">
          Tambahkan pinjaman untuk melihat cicilan berikutnya, sisa pokok, dan
          jadwal perubahan bunga.
        </p>
        <HousePhotos className="sm:hidden" />
        <Button
          asChild
          variant="ink"
          className="justify-between sm:mt-4 sm:w-[210px]"
        >
          <Link to="/monitoring/intro">
            Pantau KPR saya
            <ArrowRightIcon aria-hidden />
          </Link>
        </Button>
      </div>
      <HousePhotos className="max-sm:hidden" />
    </Panel>
  );
}

// Two photos cut in the house shape of the logo (src/brand/auth.css), the small one in front.
function HousePhotos({ className }) {
  return (
    <div className={cn("flex items-end justify-center", className)} aria-hidden>
      <img
        src={brand.art.reading}
        alt=""
        decoding="async"
        className="auth-house h-[150px] w-[142px] object-cover sm:h-[246px] sm:w-[234px]"
      />
      <img
        src={brand.art.family}
        alt=""
        decoding="async"
        className="auth-house -ml-9 h-[92px] w-[87px] object-cover sm:-ml-12 sm:h-[128px] sm:w-[122px]"
      />
    </div>
  );
}

const APPLY_STEPS = [
  ["Pilih produk", "Tentukan jenis KPR yang sesuai kebutuhanmu."],
  ["Isi data", "Isi data dan unggah dokumen langsung dari HP."],
  ["Bandingkan program", "Lihat cicilan, biaya, dan kecocokan tiap bank."],
  [
    "Ajukan online",
    "Kirim ke satu bank pilihanmu, lalu pantau statusnya.",
  ],
];

function HowItWorks() {
  return (
    <Panel data-tour="how-it-works">
      <PanelTitle>Cara mengajukan</PanelTitle>
      <ol className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 sm:gap-y-5 xl:grid-cols-4">
        {APPLY_STEPS.map(([title, desc], i) => (
          <li
            key={title}
            className="flex gap-3.5 border-t border-border py-4 sm:pb-0"
          >
            <span
              className="w-4 shrink-0 text-[22px] leading-6 font-display text-link"
              aria-hidden
            >
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-[15px] font-extrabold">{title}</span>
              <span className="text-sm leading-[21px] text-muted-foreground">
                {desc}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Insights() {
  const { data } = useResource(() => api.explore.get());
  const articles = data?.education?.slice(0, 3) ?? [];
  if (!articles.length) return null;
  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <PanelTitle>Pelajari dulu</PanelTitle>
        <MoreLink to="/explore">Lihat semua</MoreLink>
      </div>
      <ArticleList articles={articles} />
    </Panel>
  );
}

// Article rows, shared with Jelajahi.
export function ArticleList({ articles }) {
  return (
    <ul className="flex flex-col">
      {articles.map((a) => (
        <li key={a.slug} className="border-t border-border">
          <Link
            to={`/education/${a.slug}`}
            className="group flex min-h-14 items-center gap-3 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <BookOpenIcon className="size-[18px] shrink-0 text-link" aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] leading-5 font-bold underline-offset-4 group-hover:underline">
                {a.title}
              </span>
              <span className="text-[13px] leading-5 text-muted-foreground">
                {a.summary}
              </span>
            </span>
            <ArrowUpRightIcon className="size-[18px] shrink-0 text-link" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Draft progress on the ink hero: bar plus the same saved-percent readout as the wizard header.
function HeroProgress({ value, label, className }) {
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <ProgressBar
        value={value}
        label={label}
        className="h-2.5 flex-1 bg-white/20"
        barClassName="bg-cta"
      />
      <span
        className="tabular flex shrink-0 items-baseline leading-none font-extrabold tracking-[-0.03em]"
        aria-hidden
      >
        <span className="text-[26px]">{value}</span>
        <span className="text-sm">%</span>
      </span>
    </div>
  );
}

function DraftHero({ app, onDeleted }) {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  // Same phase, label and percent the wizard shows (Primary and Take Over).
  const progress = draftProgress(app);
  return (
    <HeroCard className="gap-[18px]">
      <Chip tone="glass" icon={FilePenLineIcon}>
        Draft tersimpan
      </Chip>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[28px] leading-9 font-display sm:text-[34px] sm:leading-[42px]">
          Lanjutkan pengajuan kamu
        </h2>
        <p className="text-[15px] text-white/80">
          {productName(app)} · Bagian {progress.phase} dari 3
        </p>
        <p className="text-[15px] font-bold">{progress.label}</p>
        <p className="flex items-center gap-1.5 text-[13px] text-white/80">
          <CloudCheckIcon className="size-4" aria-hidden />
          Terakhir disimpan {dateShort(app.updatedAt)}
        </p>
      </div>
      <HeroProgress
        value={progress.percent}
        label="Progres pengajuan"
        className="max-w-[620px]"
      />
      <div className="flex flex-wrap items-center gap-[18px]">
        <Button
          variant="inverse"
          size="sm"
          onClick={() => navigate(resumePath(app))}
        >
          Lanjutkan
          <ArrowRightIcon aria-hidden />
        </Button>
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="min-h-11 text-[13px] font-semibold text-white/85 underline"
        >
          Batal &amp; mulai produk lain
        </button>
      </div>
      <CancelApplicationDialog
        app={app}
        open={confirm}
        onOpenChange={setConfirm}
        title="Hapus draft pengajuan?"
        body={`Draft ${productName(app)} akan dihapus.`}
        onDone={() => {
          toast("Draft dihapus.");
          onDeleted();
        }}
      />
    </HeroCard>
  );
}

function MortgageDraftHero({ mortgage, onDeleted }) {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const step = setupStepOf(mortgage);
  return (
    <HeroCard className="grid gap-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="flex min-w-0 flex-col gap-3.5">
        <Chip tone="glass" icon={CloudCheckIcon}>
          Terakhir disimpan:{" "}
          {dateShort(mortgage.updatedAt ?? mortgage.createdAt)}
        </Chip>
        <h2 className="text-[28px] leading-9 font-display sm:text-[34px] sm:leading-[42px]">
          Lanjutkan pengaturan KPR kamu
        </h2>
        <p className="text-[15px] font-semibold text-white/90">
          Bagian {step} dari {SETUP_STEPS.length} · {SETUP_STEPS[step - 1]}
        </p>
        <HeroProgress
          value={SETUP_PERCENT[step - 1]}
          label="Progres pengaturan KPR"
          className="max-w-[580px]"
        />
      </div>
      <div className="flex flex-col items-stretch gap-2.5">
        <Button
          variant="inverse"
          onClick={() => navigate(`/monitoring/setup/${step}`)}
        >
          Lanjutkan pengaturan
          <ArrowRightIcon aria-hidden />
        </Button>
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="min-h-11 text-[13px] font-bold text-white underline"
        >
          Hapus data
        </button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Hapus data pengaturan KPR?"
        body="Data KPR yang sudah kamu isi akan dihapus permanen. Profil dan pengajuan lain tidak terpengaruh."
        confirmLabel="Hapus data"
        onConfirm={async () => {
          await api.mortgages.deleteDraft(mortgage.id);
          toast("Data pengaturan KPR dihapus.");
          onDeleted();
        }}
      />
    </HeroCard>
  );
}

function RejectedHero({ app }) {
  return (
    <section className="flex flex-col gap-4 rounded-card bg-card p-6 shadow-card sm:p-7">
      <Chip tone="bad" icon={CircleXIcon}>
        Pengajuan ditolak
      </Chip>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[28px] leading-9 font-display sm:text-[34px] sm:leading-[42px]">
          {app.selection?.bankName} · {productName(app)}
        </h2>
        <p className="text-[15px] leading-[23px] text-muted-foreground">
          {app.rejection?.displayReason} Kamu masih bisa ajukan ke bank lain
          atau perbaiki data lalu ajukan ulang.
        </p>
      </div>
      <RejectedActions app={app} />
      <MoreLink to="/my-kpr/application">Lihat detail pengajuan</MoreLink>
    </section>
  );
}

function InProcessSection({ app }) {
  const pending = app.pendingActions ?? [];
  const s = app.selection;
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <HeroCard className="gap-3.5">
          <Chip tone="glass" icon={ClockIcon}>
            Status:{" "}
            {trackerSteps(app).find((x) => x.state === "current")?.label ??
              "Diproses"}
          </Chip>
          <h2 className="text-[28px] leading-9 font-display text-pretty sm:text-[34px] sm:leading-[42px]">
            Pengajuan kamu sedang diproses bank.
          </h2>
          <p className="text-sm leading-[22px] text-white/80">
            {s?.bankName} · {productName(app)}
          </p>
          <Button asChild variant="inverse" size="sm" className="w-fit">
            <Link to="/my-kpr/application">
              Lihat detail
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        </HeroCard>
        <StageNoteCard app={app} />
        <Panel>
          <PanelTitle>Tahapan pengajuan</PanelTitle>
          <StatusStepper steps={trackerSteps(app)} />
        </Panel>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        {pending.length > 0 && (
          <Panel>
            <Chip tone="warn" icon={TriangleAlertIcon}>
              Perlu tindakan
            </Chip>
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[22px] leading-7 font-display">
                Ada dokumen yang perlu diunggah ulang
              </h2>
              <PendingDocs app={app} />
            </div>
            <Button asChild size="sm" className="w-fit">
              <Link to="/my-kpr/application">
                Upload ulang
                <ArrowRightIcon aria-hidden />
              </Link>
            </Button>
          </Panel>
        )}
        <Panel>
          <PanelTitle>Ringkasan pengajuan</PanelTitle>
          <SummaryRows
            size="sm"
            rows={[
              { k: "Bank", v: s?.bankName },
              { k: "Produk", v: productName(app) },
              { k: "Program", v: s?.productName },
              { k: "Plafon", v: rupiah(s?.loanAmount) },
              { k: "Tenor", v: tenorLabel(s?.tenorMonths) },
              {
                k: "Cicilan estimasi",
                v: `${rupiah(s?.estimatedPayment)}/bln`,
                strong: true,
              },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            Data tidak bisa diubah setelah dikirim. Hubungi CS kalau ada yang perlu dikoreksi.
          </p>
          <Button
            asChild
            variant="outline"
            size="md"
            className="justify-between"
          >
            <Link to="/my-kpr/application">
              Lihat detail pengajuan
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        </Panel>
      </div>
    </div>
  );
}

function ActiveMortgageMini({ mortgage: m, derived, takeover }) {
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PanelTitle>KPR yang kamu pantau</PanelTitle>
        <Chip tone="ok">Aktif</Chip>
      </div>
      <div className="flex items-center gap-3.5">
        <BankMark bank={m.bank} size="lg" />
        <div className="flex flex-col">
          <span className="font-extrabold">
            {m.productName || "KPR Rumah Tinggal"}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {m.bankName}
          </span>
        </div>
      </div>
      <SummaryRows
        size="sm"
        rows={[
          { k: "Sisa pokok", v: rupiah(m.outstandingPrincipal) },
          {
            k: "Pembayaran berikutnya",
            v: `${rupiah(derived.payment)} · ${dateShort(derived.nextDue)}`,
          },
        ]}
      />
      {takeover && (
        <p className="text-[13px] font-semibold text-warning">
          Tetap bayar cicilan bank lama sampai konfirmasi pelunasan resmi
          diterima.
        </p>
      )}
      <Button asChild variant="outline" size="sm" className="w-fit">
        <Link to="/my-kpr/overview">Lihat KPR Saya</Link>
      </Button>
    </Panel>
  );
}
