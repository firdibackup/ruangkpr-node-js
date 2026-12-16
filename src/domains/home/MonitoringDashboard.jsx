import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeftRightIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  LandmarkIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { api } from "@/data/api";
import { addDays } from "@/calculations/dates";
import { useResource } from "@/lib/hooks";
import {
  daysLabel,
  percentBps,
  rupiah,
  signedRupiah,
  dateShort,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { MarkPaidDialog, PropertyDialog } from "@/domains/mortgages/MyKprTabs";
import { FIXED_MILESTONES } from "@/domains/mortgages/derive";
import { defaultTakeoverGoal } from "@/domains/optimize/validation";
import { IncomeDialog } from "@/domains/profile/ProfilePages";
import {
  Chip,
  Disclaimer,
  EstimateTag,
  MoreLink,
  Notice,
  Panel,
  Spinner,
  SummaryRows,
} from "@/components/shared/ui";
import { WidgetBoard } from "./WidgetBoard";

export function MonitoringDashboard({
  mortgage: m,
  derived: d,
  snap,
  clock,
  layout,
  arranging,
  onArrangingChange,
  onChanged,
}) {
  const navigate = useNavigate();
  const [confirmStay, setConfirmStay] = useState(false);
  const [opening, setOpening] = useState(null); // mode whose program list is loading
  const [marking, setMarking] = useState(false);
  const [askIncome, setAskIncome] = useState(false);
  const [askProperty, setAskProperty] = useState(false);
  // Peluang's figures; the board reads them too, to drop the card when there is no potential.
  const explore = useResource(() => api.explore.get(), [m.id, m.version]);
  const fi = d.floatingImpact;
  const pay = d.paymentAlert;
  // "Tetap di bank" hides the warning until the next milestone.
  const nextAt = FIXED_MILESTONES.find((h) => h < d.milestone);

  // Straight to the bank list (Take Over or Refinancing) with the default goal; data the setup skipped is asked after a
  // bank is picked. A failed simulation lands on the start page, which says what to complete.
  const openPrograms = async (mode) => {
    const start = `/optimize/start?mode=${mode}`;
    setOpening(mode);
    try {
      await api.simulations.run({
        source: { type: "mortgage", id: m.id },
        input: defaultTakeoverGoal(m, mode),
      });
      navigate("/optimize/programs");
    } catch {
      navigate(start);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {d.mode === "warning" && m.rateWarningDismissedMilestone !== d.milestone && (
        <section
          className="grid grid-cols-1 gap-7 rounded-card bg-card p-6 shadow-card md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] sm:p-7"
          aria-labelledby="warn-title"
        >
          <div className="flex min-w-0 flex-col gap-4">
            <Chip tone="warn" icon={TriangleAlertIcon}>
              Peringatan bunga · H-{d.milestone}
            </Chip>
            <h2
              id="warn-title"
              className="text-[28px] leading-9 font-display text-pretty sm:text-[34px] sm:leading-[42px]"
            >
              Bunga tetap berakhir {daysLabel(d.daysUntilFixedEnd)}
            </h2>
            {fi ? (
              <SummaryRows
                rows={[
                  { k: "Bunga saat ini", v: percentBps(m.currentRateBps) },
                  {
                    k: "Estimasi bunga mengambang",
                    v: percentBps(m.estimatedFloatingRateBps),
                    tone: "warn",
                    tag: <EstimateTag />,
                  },
                  { k: "Cicilan sekarang", v: rupiah(fi.currentPayment) },
                  {
                    k: `Estimasi mulai ${dateShort(fi.resetDate)}`,
                    v: rupiah(fi.estimatedNextPayment),
                    tone: "warn",
                    tag: <EstimateTag />,
                  },
                  {
                    k: "Potensi perubahan",
                    v: `${signedRupiah(fi.monthlyDelta)}/bln`,
                    tone: fi.monthlyDelta > 0 ? "bad" : "ok",
                  },
                ]}
              />
            ) : (
              <Notice
                tone="warn"
                title="Estimasi bunga mengambang belum diisi"
                action={
                  <Link
                    to="/monitoring/setup/1?edit=home"
                    className="text-[13px] font-bold text-link underline"
                  >
                    Lengkapi data bunga
                  </Link>
                }
              >
                Isi estimasinya agar kami bisa menghitung dampak ke
                cicilan kamu.
              </Notice>
            )}
            <Button className="w-fit" onClick={() => navigate("/my-kpr/rate")}>
              Lihat perubahan bunga
              <ArrowRightIcon aria-hidden />
            </Button>
          </div>
          <div className="flex flex-col gap-3 rounded-xl bg-opp-mute p-5">
            <span className="text-[15px] font-bold">Yang bisa kamu lakukan</span>
            {[
              {
                label: "Tetap di bank sekarang",
                icon: LandmarkIcon,
                go: () => setConfirmStay(true),
              },
              {
                label: "Bandingkan Take Over",
                icon: ArrowLeftRightIcon,
                go: () => openPrograms("takeover"),
                pending: opening === "takeover",
              },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                onClick={o.go}
                disabled={!!opening}
                aria-busy={o.pending}
                className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 text-left text-sm font-bold hover:border-primary disabled:opacity-60"
              >
                <o.icon className="size-[18px]" aria-hidden />
                <span className="flex-1">{o.label}</span>
                {o.pending ? (
                  <Spinner className="size-4" />
                ) : (
                  <ChevronRightIcon className="size-4" aria-hidden />
                )}
              </button>
            ))}
            <Disclaimer>
              Bunga mengambang di atas adalah estimasi dan bisa berubah mengikuti
              kebijakan bank.
            </Disclaimer>
          </div>
        </section>
      )}

      {d.mode === null && (
        <Notice
          tone="warn"
          title="Jenis bunga belum diketahui"
          action={
            <Link
              to="/monitoring/setup/1?edit=home"
              className="text-[13px] font-bold text-link underline"
            >
              Isi jenis bunga
            </Link>
          }
        >
          Cek di aplikasi bank supaya kami bisa mengingatkan sebelum bunganya berubah.
        </Notice>
      )}

      {/* Rate alerts stay pinned above the widgets the user arranges. */}
      {d.mode === "floating" && (
        <Panel tone="soft" className="flex-row gap-3.5">
          <TrendingUpIcon className="size-6 shrink-0 text-link" aria-hidden />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-[17px] leading-6 font-bold">
              Bunga mengambang aktif · {percentBps(d.rateBps)}
            </h2>
            <p className="text-sm leading-[21px] text-muted-foreground">
              {d.previousPayment && d.payment !== d.previousPayment
                ? `Cicilan ${d.payment > d.previousPayment ? "naik" : "turun"} ${rupiah(Math.abs(d.payment - d.previousPayment))} per bulan sejak bunga tetap berakhir.`
                : "Bunga bisa berubah mengikuti kebijakan bank."}
            </p>
            <MoreLink to="/my-kpr/rate" className="-mb-2.5">
              Lihat perubahan bunga
            </MoreLink>
          </div>
        </Panel>
      )}

      <WidgetBoard
        layout={layout}
        editing={arranging}
        onEditingChange={onArrangingChange}
        onSaved={onChanged}
        widgetProps={{
          m,
          d,
          clock,
          explore,
          onAskIncome: () => setAskIncome(true),
          onAskProperty: () => setAskProperty(true),
          onOpenPrograms: openPrograms,
          opening,
          onMarkPaid: () => setMarking(true),
        }}
      />

      {askIncome && (
        <IncomeDialog
          finance={m.finance}
          onClose={() => setAskIncome(false)}
          onSaved={() => {
            setAskIncome(false);
            onChanged();
          }}
        />
      )}

      {askProperty && (
        <PropertyDialog
          m={m}
          clock={clock}
          onClose={() => setAskProperty(false)}
          onSaved={() => {
            setAskProperty(false);
            onChanged();
          }}
        />
      )}

      {marking && (
        <MarkPaidDialog
          onOpenChange={() => setMarking(false)}
          m={m}
          payment={d.payment}
          dueOptions={d.payableDues}
          initialDue={pay?.due ?? d.nextDue}
          clock={clock}
          onDone={onChanged}
          uploadRules={snap.config.upload}
        />
      )}

      <ConfirmDialog
        open={confirmStay}
        onOpenChange={setConfirmStay}
        destructive={false}
        title="Tetap di bank sekarang?"
        body={`Peringatan ini disembunyikan dari Beranda. ${
          nextAt
            ? `Kami tampilkan lagi saat bunga tetap tinggal ${nextAt} hari (${dateShort(addDays(m.fixedUntil, -nextAt))}).`
            : "Peringatan tidak muncul lagi sebelum bunga tetap berakhir."
        } Pengingat pembayaran tetap berjalan.`}
        confirmLabel="Ya, sembunyikan"
        onConfirm={async () => {
          await api.mortgages.dismissRateWarning(m.id);
          onChanged();
        }}
      />
    </div>
  );
}
