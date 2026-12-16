import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  CircleCheckIcon,
  CircleIcon,
  ClockIcon,
  HeadsetIcon,
} from "lucide-react";
import { api, showDemoControls, mockControls } from "@/data/api";
import { DOC_LABELS } from "@/data/documentRules";
import { useResource } from "@/lib/hooks";
import { dateLong, dateShort, percentBps, rupiah, tenorLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/AppShell";
import { ContactCsDialog } from "@/components/shared/dialogs";
import { Timeline } from "@/components/shared/progress";
import { UploadRow } from "@/components/shared/UploadRow";
import {
  Chip,
  ErrorPanel,
  Panel,
  PanelTitle,
  PageSkeleton,
  SummaryRows,
} from "@/components/shared/ui";
import { activeApplication } from "@/domains/home/selectHomeState";
import { deriveMortgage } from "@/domains/mortgages/derive";
import { CancelApplicationDialog } from "./CancelApplicationDialog";
import { RejectedActions } from "./RejectedActions";
import {
  STATUS_LABEL,
  productName,
  resumePath,
  stepsOf,
  trackerSteps,
} from "./meta";
import { KprSwitch } from "./KprSwitch";
import { brand } from "@/brand/brand";

const CANCELLABLE = [
  "docs_verification",
  "additional_docs_requested",
  "bank_processing",
  "appraisal",
];

// The team's note for the current stage (spec 2026-10-13 §4.2). Appraisal always shows: the agreed schedule, or that
// the team will confirm it on WhatsApp.
export function StageNoteCard({ app }) {
  const note = app.stageNotes?.[app.status];
  const appraisal = app.status === "appraisal";
  if (!note && !appraisal) return null;
  const s = note?.schedule;
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PanelTitle>Info dari tim {brand.name}</PanelTitle>
        {appraisal && !s ? (
          <Chip tone="warn" icon={ClockIcon}>
            Menunggu konfirmasi
          </Chip>
        ) : (
          <Chip tone="info">{STATUS_LABEL[app.status]}</Chip>
        )}
      </div>
      {appraisal && !s && (
        <p className="text-sm leading-[22px] text-foreground">
          Jadwal appraisal akan dikonfirmasi tim lewat WhatsApp.
        </p>
      )}
      {s && (
        <SummaryRows
          size="sm"
          rows={[
            { k: "Tanggal", v: dateLong(s.date) },
            { k: "Jam", v: s.time },
            { k: "Lokasi", v: s.location },
          ]}
        />
      )}
      {note?.message && (
        <p className="text-sm leading-[22px] text-foreground">{note.message}</p>
      )}
      {note && (
        <span className="text-xs text-muted-foreground">
          Diperbarui {dateShort(note.updatedAt)}
        </span>
      )}
    </Panel>
  );
}

// Each document the team asked again, with its reason.
export function PendingDocs({ app }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {(app.pendingActions ?? []).map((p) => (
        <li key={p.id} className="text-sm leading-[21px] text-foreground">
          <span className="font-bold">{DOC_LABELS[p.documentType] ?? p.documentType}</span> — {p.message}
        </li>
      ))}
    </ul>
  );
}

export function ApplicationTracker() {
  const {
    data: snap,
    error,
    reload,
    setData,
  } = useResource(() => api.dashboard.getSnapshot());
  if (!snap) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />;
  const app =
    activeApplication(snap.applications) ??
    snap.applications.find((a) => a.status === "disbursed");
  if (!app) return <Navigate to="/my-kpr" replace />;
  const activeMortgage = snap.mortgages.find((m) => m.status === "active");
  const setApp = (next) =>
    setData((s) => ({
      ...s,
      applications: s.applications.map((a) => (a.id === next.id ? next : a)),
    }));

  return (
    <>
      <PageHeader
        title="Status pengajuan"
        subtitle={[productName(app), app.selection?.bankName].filter(Boolean).join(" · ")}
      />
      {activeMortgage && <KprSwitch current="application" />}
      {app.status === "draft" ? (
        <DraftChecklist app={app} onDeleted={reload} />
      ) : (
        <Tracker app={app} snap={snap} onChange={setApp} reload={reload} />
      )}
    </>
  );
}

function DraftChecklist({ app, onDeleted }) {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const steps = stepsOf(app);
  return (
    <Panel className="max-w-[720px] gap-5 sm:p-7">
      <div className="flex flex-col gap-1.5">
        <Chip tone="mute">Draft</Chip>
        <PanelTitle>Pengajuan kamu belum dikirim</PanelTitle>
        <p className="text-[13px] text-muted-foreground">
          Terakhir diedit: {dateShort(app.updatedAt)}
        </p>
      </div>
      <ol className="flex flex-col gap-1">
        {steps.map((label, i) => {
          const n = i + 1;
          const state =
            n < app.currentStep
              ? "done"
              : n === app.currentStep
                ? "current"
                : "todo";
          return (
            <li
              key={label}
              aria-current={state === "current" ? "step" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3.5 py-3",
                state === "current" && "bg-secondary",
              )}
            >
              {state === "done" ? (
                <CircleCheckIcon className="size-5 text-success" aria-hidden />
              ) : (
                <CircleIcon
                  className={cn(
                    "size-5",
                    state === "current"
                      ? "text-primary"
                      : "text-muted-foreground",
                  )}
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "flex-1 text-sm",
                  state === "current" ? "font-extrabold" : "font-semibold",
                  state === "todo" && "text-muted-foreground",
                )}
              >
                {label}
              </span>
              <span
                className={cn(
                  "text-xs font-bold",
                  state === "done"
                    ? "text-success"
                    : state === "current"
                      ? "text-primary"
                      : "text-muted-foreground",
                )}
              >
                {state === "done"
                  ? "Selesai"
                  : state === "current"
                    ? "Posisi kamu sekarang"
                    : "Belum"}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-3">
        <Button size="md" onClick={() => navigate(resumePath(app))}>
          Lanjutkan pengajuan
        </Button>
        <Button
          size="md"
          variant="neutral"
          className="text-danger"
          onClick={() => setConfirm(true)}
        >
          Hapus draft
        </Button>
      </div>
      <CancelApplicationDialog
        app={app}
        open={confirm}
        onOpenChange={setConfirm}
        title="Hapus draft pengajuan?"
        body="Draft pengajuan ini akan dihapus."
        onDone={() => {
          toast("Draft dihapus.");
          navigate("/", { replace: true });
          onDeleted();
        }}
      />
    </Panel>
  );
}

// The team has started on the documents: one is already checked, or a re-upload they asked for came back.
const reviewStarted = (app) =>
  Object.values(app.documents ?? {}).some(
    (d) => d.status === "verified" || d.review,
  ) ||
  (app.statusHistory ?? []).some(
    (h) => h.status === "additional_docs_requested",
  );

function heroFor(app, snap) {
  const bn = app.selection?.bankName ?? "Bank";
  const ob = app.data.oldLoan?.bankName ?? "bank lama";
  const old = app.mortgageId
    ? snap.mortgages.find((m) => m.id === app.mortgageId)
    : null;
  const s = app.selection;
  const finalRows = [
    { k: "Plafon", v: rupiah(s.loanAmount) },
    {
      k: "Bunga",
      v: `${percentBps(s.fixedRateBps)} tetap ${s.fixedMonths / 12} th`,
    },
    { k: "Tenor", v: tenorLabel(s.tenorMonths) },
    { k: "Cicilan", v: `${rupiah(s.estimatedPayment)}/bln` },
    ...(app.optimizationMode === "topup" && s.netTopup != null
      ? [{ k: "Dana bersih dicairkan (estimasi)", v: rupiah(s.netTopup) }]
      : []),
  ];
  switch (app.status) {
    case "docs_verification":
      // Fresh from submit, nobody has looked at it yet: say it is queued, not that it is being checked.
      if (!reviewStarted(app))
        return {
          tag: "Verifikasi dokumen",
          title: "Pengajuan masuk antrean verifikasi dokumen",
          body: `Tim ${brand.name} akan memeriksa kelengkapan dokumen sebelum diteruskan ke ${bn}. Jika ada yang perlu diperbarui, permintaannya muncul di halaman ini dan di Aktivitas.`,
        };
      return {
        tag: "Verifikasi dokumen",
        title: "Dokumen sedang diverifikasi",
        body: "Jika ada dokumen yang perlu diperbarui, permintaannya muncul di halaman ini dan di Aktivitas.",
      };
    case "additional_docs_requested":
      return {
        tag: "Verifikasi dokumen",
        title: "Ada dokumen yang perlu diunggah ulang",
        body: "Unggah ulang dokumen yang diminta di bawah ini supaya verifikasi bisa lanjut.",
      };
    case "bank_processing":
      return {
        tag: "Proses bank",
        title: `${bn} sedang menganalisis pengajuan`,
        body: "Kami kabari lewat notifikasi jika ada yang perlu kamu lengkapi.",
      };
    case "appraisal":
      return {
        tag: "Appraisal",
        title: "Appraisal properti dijadwalkan",
        body: `Tim ${brand.name} akan mengonfirmasi jadwal survei properti dengan kamu lewat WhatsApp. Nilai appraisal bisa berbeda dari estimasi kamu.`,
      };
    case "approved":
      return {
        tag: "Disetujui",
        title: "Pengajuan disetujui",
        body: `${bn} menyetujui pengajuan kamu. Angka final mengikuti offering letter.${app.productType === "takeover" ? " Berikutnya: pelunasan KPR lama, lalu akad KPR baru." : " Berikutnya: jadwal akad."}`,
        rows: finalRows,
      };
    case "old_mortgage_settlement":
      return {
        tag: "Pelunasan KPR lama",
        title: "Pelunasan KPR lama sedang berjalan",
        body: `${bn} sedang menyelesaikan pelunasan KPR kamu di ${ob}. Tetap bayar cicilan bank lama sampai konfirmasi pelunasan resmi diterima. Jangan hentikan pembayaran sendiri.`,
        rows: [
          { k: "Status dokumen jaminan", v: "Sedang dialihkan" },
          ...(old
            ? [
                {
                  k: `Cicilan berikutnya di ${ob}`,
                  v: `${dateShort(deriveMortgage(old, snap.clock).nextDue)} · ${rupiah(old.currentPayment)}`,
                },
              ]
            : []),
        ],
      };
    case "akad":
      return {
        tag: app.productType === "takeover" ? "Akad KPR baru" : "Akad",
        title: "Menunggu jadwal akad",
        body:
          app.productType === "takeover"
            ? `KPR di ${ob} sudah lunas. Tanda tangani akad dengan ${bn} sesuai jadwal yang dikirim bank.`
            : `Tanda tangani akad dengan ${bn} sesuai jadwal yang dikirim bank dan notaris.`,
        rows: finalRows,
      };
    case "disbursed":
      return {
        tag: "Selesai",
        title: `${productName(app)} selesai`,
        body:
          app.productType === "takeover"
            ? `KPR di ${ob} sudah ditutup. KPR baru di ${bn} aktif. Pemantauan memakai data final akad, bukan estimasi simulasi.`
            : `KPR kamu di ${bn} sudah aktif. Pengingat pembayaran sudah dijadwalkan.`,
        rows: finalRows,
        cta: true,
      };
    default:
      return null;
  }
}

const DOC_STATE = {
  pending: { v: "Belum diunggah", tone: "mute" },
  uploaded: { v: "Diterima" },
  verified: { v: "Terverifikasi", tone: "ok" },
  needs_update: { v: "Perlu diperbarui", tone: "warn" },
};

function Tracker({ app, snap, onChange, reload }) {
  const navigate = useNavigate();
  const [cancel, setCancel] = useState(false);
  const [cs, setCs] = useState(false);
  const s = app.selection;
  const rejected = app.status === "rejected";
  const hero = heroFor(app, snap);
  const pending = app.pendingActions ?? [];
  const docs = app.requiredDocuments.filter((d) => d.required || app.documents[d.type]);
  const upload = (type) => async (file, onProgress) => {
    const next = await api.applications.uploadDocument(
      app.id,
      { documentType: type, file },
      { onProgress },
    );
    onChange(next);
    toast(`Dokumen terbaru terkirim ke tim ${brand.name}.`);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <Panel className="gap-5 sm:p-8">
          <Chip tone={rejected ? "bad" : ["approved", "disbursed"].includes(app.status) ? "ok" : "warn"}>
            {rejected ? "Pengajuan ditolak" : hero.tag}
          </Chip>
          <div className="flex flex-col gap-3">
            <h2 className="text-[30px] leading-[1.15] font-display text-pretty sm:text-[38px]">
              {rejected ? `${s?.bankName ?? "Bank"} belum menyetujui pengajuan ini` : hero.title}
            </h2>
            {!rejected && <p className="max-w-[640px] text-sm leading-[22px] text-muted-foreground">{hero.body}</p>}
          </div>
          {hero?.rows && <SummaryRows size="sm" rows={hero.rows} />}
          {hero?.cta && (
            <Button className="w-fit" size="md" onClick={() => navigate("/my-kpr/overview")}>
              Pantau KPR {app.productType === "takeover" ? "baru" : "saya"}
            </Button>
          )}
          <Timeline
            label="Tahapan pengajuan"
            steps={trackerSteps(app).map(({ label, state, date, eta }) => ({
              label,
              state,
              sub: state === "current" ? `Sedang berlangsung · ${eta}` : state === "todo" ? eta : date,
            }))}
          />
        </Panel>
        {!rejected && <StageNoteCard app={app} />}

        {pending.length > 0 && (
          <section className="flex flex-col gap-3.5 rounded-card border border-warning-border bg-warning-bg p-5 sm:p-6">
            <PanelTitle sub={`Permintaan tim ${brand.name} · ${dateShort(pending[0].requestedAt)}`}>Dokumen perlu diperbarui</PanelTitle>
            <PendingDocs app={app} />
            <div className="flex flex-col gap-3">
              {docs
                .filter((d) => app.documents[d.type]?.status === "needs_update")
                .map((d) => (
                  <UploadRow key={d.type} doc={d} state={app.documents[d.type]} compact onUpload={upload(d.type)} rules={snap.config.upload} />
                ))}
            </div>
          </section>
        )}

        {rejected && (
          <Panel className="sm:p-7">
            <PanelTitle>Alasan bank</PanelTitle>
            <p className="text-base leading-6 font-bold">{app.rejection?.displayReason}</p>
            <div className="flex flex-col gap-2 text-sm leading-[22px]">
              <h3 className="font-bold">Yang bisa kamu lakukan</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                <li>Pilih tenor lebih panjang</li>
                <li>{app.optimizationMode === "topup" ? "Kurangi dana tambahan" : "Kurangi jumlah pinjaman atau tambah uang muka"}</li>
                <li>Pilih program bank lain</li>
              </ul>
              <span className="text-xs text-muted-foreground">Saran ini tidak menjamin persetujuan pada pengajuan berikutnya.</span>
            </div>
            <RejectedActions app={app} />
            <span className="text-xs text-muted-foreground">Ditolak {dateShort(app.rejection?.rejectedAt)} · tetap tersimpan di riwayat</span>
          </Panel>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {!rejected && (
          <Panel className="gap-2">
            <PanelTitle>Dokumen</PanelTitle>
            <SummaryRows size="sm" rows={docs.map((d) => ({ k: d.label, ...(DOC_STATE[app.documents[d.type]?.status] ?? DOC_STATE.pending) }))} />
          </Panel>
        )}
        <Panel className="gap-2">
          <PanelTitle>Program dipilih</PanelTitle>
          <SummaryRows
            size="sm"
            rows={[
              app.productType === "takeover" && {
                k: "Bank lama",
                v: app.data.oldLoan?.bankName,
              },
              {
                k: app.productType === "takeover" ? "Bank baru" : "Bank",
                v: s?.bankName,
              },
              { k: "Produk", v: productName(app) },
              {
                k: "Program",
                v: `${s?.productName} · ${percentBps(s?.fixedRateBps)}`,
              },
              { k: "Plafon", v: rupiah(s?.loanAmount) },
              { k: "Tenor", v: tenorLabel(s?.tenorMonths) },
              {
                k: [
                  "approved",
                  "akad",
                  "disbursed",
                  "old_mortgage_settlement",
                ].includes(app.status)
                  ? "Cicilan final"
                  : "Cicilan estimasi",
                v: `${rupiah(s?.estimatedPayment)}/bln`,
                strong: true,
              },
              app.optimizationMode === "topup" &&
                s?.netTopup != null && {
                  k: "Dana bersih (estimasi)",
                  v: rupiah(s.netTopup),
                },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            Data yang sudah dikirim tidak bisa diubah sendiri. Hubungi CS kalau
            ada yang perlu dikoreksi.
          </p>
        </Panel>
        <div className="flex flex-col gap-2.5">
          <Button variant="outline" size="md" className="justify-between" onClick={() => setCs(true)}>
            Hubungi CS
            <HeadsetIcon aria-hidden />
          </Button>
          {CANCELLABLE.includes(app.status) && (
            <Button
              variant="ghost"
              size="md"
              className="text-danger hover:bg-danger-bg"
              onClick={() => setCancel(true)}
            >
              Batalkan pengajuan
            </Button>
          )}
        </div>
        {showDemoControls &&
          !["rejected", "disbursed"].includes(app.status) && (
            <DemoControls app={app} reload={reload} />
          )}
      </div>

      <CancelApplicationDialog
        app={app}
        open={cancel}
        onOpenChange={setCancel}
        title="Yakin batalkan pengajuan ini?"
        body={`Pengajuan akan ditarik dari ${s?.bankName}.`}
        confirmLabel="Ya, batalkan"
        onDone={() => {
          toast("Pengajuan dibatalkan.");
          navigate("/", { replace: true });
        }}
      />
      <ContactCsDialog
        open={cs}
        onOpenChange={setCs}
        support={snap.config.support}
        name={snap.profile?.fullName || snap.user?.name}
        email={snap.profile?.email || snap.user?.contact}
        topic={`pengajuan ${productName(app)} di ${s?.bankName}`}
      />
    </div>
  );
}

function DemoControls({ app, reload }) {
  const flow =
    app.productType === "takeover"
      ? [
          "docs_verification",
          "bank_processing",
          "appraisal",
          "approved",
          "old_mortgage_settlement",
          "akad",
          "disbursed",
        ]
      : [
          "docs_verification",
          "bank_processing",
          "appraisal",
          "approved",
          "akad",
          "disbursed",
        ];
  const at = flow.indexOf(
    app.status === "additional_docs_requested"
      ? "docs_verification"
      : app.status,
  );
  const act = (fn) => () => {
    fn(app.id);
    reload();
  };
  return (
    <div className="flex flex-col gap-2.5 rounded-card border border-dashed border-input p-[18px]">
      <span className="text-[13px] font-bold text-muted-foreground">
        Mode demo: simulasi respons bank
      </span>
      <div className="flex flex-wrap gap-2">
        {at < flow.length - 1 && (
          <button
            type="button"
            onClick={act(mockControls.advanceApplication)}
            className="min-h-11 rounded-md bg-primary px-3.5 text-[13px] font-bold text-white"
          >
            Majukan ke: {STATUS_LABEL[flow[at + 1]]}
          </button>
        )}
        {/* Same status matrix as the admin (doc 04 §9.1): rejection from the bank stages, revisions while verifying. */}
        {["bank_processing", "appraisal"].includes(app.status) && (
          <button
            type="button"
            onClick={act(mockControls.rejectApplication)}
            className="min-h-11 rounded-md border border-border bg-card px-3.5 text-[13px] font-bold hover:border-primary"
          >
            Simulasikan ditolak
          </button>
        )}
        {app.status === "docs_verification" && (
          <button
            type="button"
            onClick={act((id) =>
              mockControls.requestDocument(
                id,
                app.productType === "primary"
                  ? "income_proof"
                  : "bank_statement",
              ),
            )}
            className="min-h-11 rounded-md border border-border bg-card px-3.5 text-[13px] font-bold hover:border-primary"
          >
            Minta dokumen tambahan
          </button>
        )}
      </div>
      <Link to="/activity" className="flex min-h-11 w-fit items-center text-[13px] font-bold text-link hover:underline">
        Lihat di Aktivitas
      </Link>
    </div>
  );
}
