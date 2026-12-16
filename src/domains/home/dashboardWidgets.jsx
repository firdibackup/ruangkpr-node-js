import { Link } from "react-router-dom";
import {
  ArrowLeftRightIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  HeartPulseIcon,
  HouseIcon,
} from "lucide-react";
import { PiLockSimpleFill } from "react-icons/pi";
import {
  dateLong,
  dateShort,
  daysLabel,
  monthName,
  monthYear,
  percentBps,
  percentProgress,
  percentRatio,
  rupiah,
  rupiahShort,
  tenorLabel,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  BankMark,
  Chip,
  Disclaimer,
  EmptyState,
  IconBox,
  InfoTip,
  MoreLink,
  Notice,
  Panel,
  ProgressBar,
  Skeleton,
  Spinner,
  SummaryRows,
} from "@/components/shared/ui";
import { progressGap, rateTypeLabel } from "@/domains/mortgages/setupMeta";
import { opportunityPotential } from "./widgets/widgetData";

// Bodies of the Home board widgets. Each root fills its cell and adapts through container queries:
// width via @md:/@2xl:, height via [@container(min-height|max-height:…)]. Only a sized grid cell answers
// height queries, so the one-column list always shows the default content. Key figures are sized in em:
// the board zooms a grid cell's font-size as the cell grows (see contentZoom), so they grow with it.

export const HEALTH_SENTENCE = {
  dti: "Rasio cicilan kamu cukup tinggi.",
  ltv: "Porsi pinjaman terhadap nilai rumah masih tinggi.",
  rate: "Masa bunga tetap segera berakhir.",
  progress: "Pokok yang lunas masih sedikit, wajar di awal masa KPR.",
};
// What KPR Health is, behind its ⓘ on Home and on the Health page.
export const HEALTH_ABOUT =
  "KPR Health menilai kondisi KPR kamu dari 0–100: aman, perlu diperhatikan, atau berisiko. Skornya rata-rata dari 4 komponen: beban cicilan, nilai properti, risiko bunga, dan progres pinjaman. Bukan skor kredit bank, bukan keputusan persetujuan KPR";
const HEALTH_MISSING = {
  dti: "penghasilan",
  ltv: "estimasi nilai properti",
  rate: "jenis bunga",
  progress: "data pokok pinjaman",
};
// Names the data a partial score still waits for, never a generic "some components".
export const healthMissing = (health) =>
  new Intl.ListFormat("id").format(
    health.components
      .filter((c) => c.score === null)
      .map((c) => HEALTH_MISSING[c.key]),
  );
// 270° gauge of the score; `ink` sits on the dark panel, where the chip carries the level.
const TONE_COLOR = { ok: "var(--chart-ok)", warn: "var(--chart-warn)", bad: "var(--chart-bad)" };
const INK_COLOR = { ok: "var(--cta)", warn: "var(--palette-warning-200)", bad: "var(--palette-warning-200)" };

export function HealthRing({ health, size = 112, ink = false }) {
  const arc = (length, stroke) => (
    <circle cx="50" cy="50" r="45" fill="none" stroke={stroke} strokeWidth="7" strokeLinecap="round" pathLength="100" strokeDasharray={`${length} 100`} transform="rotate(135 50 50)" />
  );
  return (
    <div
      className={cn("relative shrink-0", ink && "text-white")}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`KPR Health ${health.score} dari 100${health.partial ? ", skor parsial" : ""}`}
    >
      <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
        {arc(75, ink ? "color-mix(in srgb, white 20%, transparent)" : "var(--chart-track)")}
        {health.score > 0 && arc(health.score * 0.75, (ink ? INK_COLOR : TONE_COLOR)[health.tone])}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="leading-none font-display tabular" style={{ fontSize: size * 0.38 }}>
          {health.score}
        </span>
        <span className={cn("font-semibold", !ink && "text-muted-foreground")} style={{ fontSize: Math.max(12, size * 0.12) }}>
          / 100
        </span>
      </div>
    </div>
  );
}

// The shortest cells (Health at its minimum) keep only the title and the button.
const SHORT_HIDDEN = "[@container(max-height:14rem)]:hidden";

// A locked widget renders its real card with example data, blurred whole under frosted glass with a lock
// prompt. The example is inert and hidden from assistive tech, so it never reads as the user's own numbers.
export function LockedPreview({ preview, title, children, action }) {
  return (
    <div className="grid rounded-card shadow-card *:[grid-area:1/1]">
      <div inert aria-hidden>
        {preview}
      </div>
      <EmptyState
        media={
          <IconBox
            icon={PiLockSimpleFill}
            tone="solid"
            className="[@container(max-height:16rem)]:hidden"
          />
        }
        title={title}
        action={action}
        className="justify-center bg-card/85 p-5 backdrop-blur-[2px] sm:p-6"
      >
        <span className={SHORT_HIDDEN}>{children}</span>
      </EmptyState>
    </div>
  );
}

function OpportunityWidget({
  d,
  explore,
  onAskIncome,
  onAskProperty,
  onOpenPrograms,
  opening,
}) {
  // Health unlocks with penghasilan; Peluang also needs the property value.
  const healthLocked = !(d.income > 0);
  const locked = healthLocked || d.partialProperty;
  const missing = [
    healthLocked && "penghasilan",
    d.partialProperty && "nilai properti",
  ]
    .filter(Boolean)
    .join(" dan ");
  const opp = explore.data?.opportunity;
  const has = opportunityPotential(opp);
  const potentials = locked
    ? SAMPLE_POTENTIALS
    : [
        has.takeover && {
          mode: "takeover",
          label: "Peluang Take Over",
          value: `±${rupiahShort(opp.bestMonthlySaving)}`,
          note: `Estimasi penghematan per bulan di ${opp.bestBankName}${opp.comparedTo === "floating_estimate" ? ", dibanding estimasi cicilan mengambang" : ""}.${opp.bestBreakEvenMonth ? ` Balik modal dalam ${opp.bestBreakEvenMonth} bulan.` : ""}`,
        },
        has.topup && {
          mode: "topup",
          label: "Peluang dana tambahan",
          value: `±${rupiahShort(opp.maxGrossTopup)}`,
          note: `Dana kotor maksimum dari ${opp.maxLtvBps / 100}% estimasi nilai rumah, dikurangi sisa pokok.`,
        },
      ].filter(Boolean);
  const card = (
    <Panel className="h-full gap-3.5" aria-labelledby="opp-title">
      <h2 id="opp-title" className="text-[24px] leading-8 font-display">
        Peluang untuk KPR kamu
      </h2>
      {!locked && explore.loading && !explore.data ? (
        <div
          className="grid flex-1 grid-cols-1 gap-4 @xl:grid-cols-2"
          aria-busy="true"
        >
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      ) : potentials.length ? (
        <ul className="grid flex-1 grid-cols-1 gap-5 @xl:auto-cols-fr @xl:grid-flow-col @xl:gap-0">
          {potentials.map((p) => (
            <li
              key={p.mode}
              className="flex flex-col gap-1 border-border not-first:border-t not-first:pt-5 @xl:not-first:border-t-0 @xl:not-first:border-l @xl:not-first:pt-0 @xl:not-first:pl-6 @xl:not-last:pr-6"
            >
              <h3 className="text-[15px] font-bold">{p.label}</h3>
              <span className="text-[2em] leading-[1.2] font-display tabular">
                {p.value}
              </span>
              <p className="text-sm leading-[21px] text-muted-foreground">
                {p.note}
              </p>
              {/* Opens the bank list straight away (see MonitoringDashboard openPrograms). */}
              <Button
                variant="outline"
                size="md"
                className="mt-2 w-full justify-between @xl:mt-auto"
                onClick={() => onOpenPrograms(p.mode)}
                disabled={!!opening}
                aria-busy={opening === p.mode}
                aria-label={`Bandingkan pilihan: ${p.label}`}
              >
                Bandingkan pilihan
                {opening === p.mode ? (
                  <Spinner className="size-4" />
                ) : (
                  <ArrowRightIcon aria-hidden />
                )}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        // Seen only while arranging or in the gallery: Home drops the card while there is no potential.
        <p className="text-sm leading-[21px] text-muted-foreground">
          Belum ada peluang Take Over atau dana tambahan saat ini. Kartu ini
          tampil di Beranda saat ada peluang.
        </p>
      )}
    </Panel>
  );
  if (!locked) return card;
  return (
    <LockedPreview
      preview={card}
      title="Buka peluang KPR kamu"
      action={
        <Button size="sm" onClick={healthLocked ? onAskIncome : onAskProperty}>
          {healthLocked ? "Isi penghasilan" : "Isi nilai properti"}
        </Button>
      }
    >
      Lengkapi {missing} untuk melihat peluang cicilan lebih ringan dan dana tambahan.
    </LockedPreview>
  );
}

// Example figures for the blurred preview, never the user's own.
const SAMPLE_POTENTIALS = [
  {
    mode: "takeover",
    label: "Peluang Take Over",
    value: "±Rp1,2 jt",
    note: "Estimasi penghematan per bulan. Balik modal dalam 14 bulan.",
  },
  {
    mode: "topup",
    label: "Peluang dana tambahan",
    value: "±Rp162,4 jt",
    note: "Dana kotor maksimum dari estimasi nilai rumah, dikurangi sisa pokok.",
  },
];

// Example score for the blurred preview, never the user's own.
const SAMPLE_HEALTH = {
  score: 68,
  tone: "warn",
  label: "Perlu perhatian",
  components: [{ key: "progress", score: 40 }],
};
const SAMPLE_DTI = 0.38;

function HealthWidget({ d, onAskIncome }) {
  const locked = !(d.income > 0);
  const health = locked ? SAMPLE_HEALTH : d.health;
  const weakest = [...health.components]
    .filter((c) => c.score !== null)
    .sort((a, b) => a.score - b.score)[0];
  const card = (
    <Panel tone="soft" className="h-full gap-2.5">
      <div className="flex items-center gap-2.5">
        <HeartPulseIcon className="size-5 shrink-0 text-link" aria-hidden />
        <h2 className="flex items-center gap-1.5 text-[15px] font-bold">
          KPR Health
          <InfoTip label="Tentang KPR Health">{HEALTH_ABOUT}</InfoTip>
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          role="img"
          aria-label={`KPR Health ${health.score} dari 100${health.partial ? ", skor parsial" : ""}`}
          className="flex items-baseline gap-1"
        >
          <span className="text-[3em] leading-none font-display tabular">
            {health.score}
          </span>
          <span className="text-[15px] font-medium text-muted-foreground">
            / 100
          </span>
        </span>
        <Chip tone={health.tone}>{health.label}</Chip>
      </div>
      <p className={cn("text-sm leading-[21px] text-muted-foreground", SHORT_HIDDEN)}>
        {health.partial
          ? `Skor sementara. Lengkapi ${healthMissing(health)}.`
          : health.tone === "ok"
            ? "Kondisi KPR kamu sehat."
            : weakest?.key === "dti"
              ? `Rasio cicilan ${percentRatio(locked ? SAMPLE_DTI : d.dti.dtiRatio)} dari penghasilan.`
              : HEALTH_SENTENCE[weakest?.key]}
      </p>
      <MoreLink to="/my-kpr/health" className="mt-auto -mb-2">
        Lihat penyebab
      </MoreLink>
    </Panel>
  );
  if (!locked) return card;
  return (
    <LockedPreview
      preview={card}
      title="Buka KPR Health"
      action={
        <Button size="sm" onClick={onAskIncome}>
          Isi penghasilan
        </Button>
      }
    >
      Isi penghasilan untuk melihat skor kesehatan KPR kamu.
    </LockedPreview>
  );
}

function NextPaymentWidget({ d, onMarkPaid }) {
  const pay = d.paymentAlert;
  const late = pay?.days < 0;
  return (
    <Panel className="gap-2.5">
      <h2 className="flex items-center gap-2.5 text-[15px] font-bold">
        <CalendarDaysIcon className="size-5 shrink-0 text-link" aria-hidden />
        Pembayaran berikutnya
      </h2>
      <span className="text-[2.5em] leading-[1.15] font-display tabular">
        {rupiah(d.payment)}
      </span>
      <span
        className={cn(
          "text-sm leading-[21px]",
          late
            ? "font-bold text-danger"
            : pay
              ? "font-bold text-warning"
              : "text-muted-foreground",
        )}
      >
        Jatuh tempo {dateLong(pay?.due ?? d.nextDue)} ·{" "}
        {late
          ? `terlambat ${-pay.days} hari`
          : daysLabel(pay?.days ?? d.daysToNextDue)}
      </span>
      {pay ? (
        <div className="mt-auto flex flex-wrap items-center gap-x-4">
          <Button
            size="md"
            className="flex-1 justify-between whitespace-nowrap"
            onClick={onMarkPaid}
          >
            Tandai sudah dibayar
            <CircleCheckIcon aria-hidden />
          </Button>
          <Link
            to="/my-kpr/payment"
            className="flex min-h-11 items-center text-sm font-bold text-link underline-offset-4 hover:underline"
          >
            Rincian
          </Link>
        </div>
      ) : (
        <Button asChild size="md" className="mt-auto justify-between">
          <Link to="/my-kpr/payment">
            Lihat pembayaran
            <ArrowRightIcon aria-hidden />
          </Link>
        </Button>
      )}
    </Panel>
  );
}

// Three rows by default; taller cells reveal more of the schedule.
const EXTRA_ROWS = [
  "hidden [@container(min-height:26rem)]:table-row",
  "hidden [@container(min-height:29rem)]:table-row",
  "hidden [@container(min-height:32rem)]:table-row",
];

function AmortizationWidget({ d }) {
  // The same dates as the full schedule and Sisa Tenor: a month marked early stays until its due date passes.
  const upcoming = d.schedule?.rows.slice(0, 3 + EXTRA_ROWS.length) ?? [];
  return (
    <Panel className="gap-3.5">
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] leading-7 font-display">Jadwal amortisasi</h2>
        {d.schedule && (
          <p className="text-[13px] text-muted-foreground">
            Sisa {d.schedule.rows.length} cicilan · perkiraan lunas{" "}
            {monthYear(d.estimatedEndDate)}
          </p>
        )}
      </div>
      {d.schedule ? (
        <table className="w-full text-[13px] tabular">
          <caption className="sr-only">
            Cicilan berikutnya. Tanda * = bunga estimasi.
          </caption>
          <thead className="text-xs font-extrabold text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-2 text-left">
                Jatuh tempo
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Pokok
              </th>
              <th scope="col" className="py-2 pl-2 text-right @sm:px-2">
                Bunga
              </th>
              <th scope="col" className="py-2 pl-2 text-right @max-sm:hidden">
                Sisa pokok
              </th>
            </tr>
          </thead>
          <tbody>
            {upcoming.map((r, i) => (
              <tr
                key={r.month}
                className={cn("border-t border-border", EXTRA_ROWS[i - 3])}
              >
                <th scope="row" className="py-2.5 pr-2 text-left font-bold">
                  {monthYear(r.dueDate)}
                  {r.estimatedRate && "*"}
                </th>
                <td className="px-2 py-2.5 text-right">
                  {rupiah(r.principal)}
                </td>
                <td className="py-2.5 pl-2 text-right @sm:px-2">
                  {rupiah(r.interest)}
                </td>
                <td className="py-2.5 pl-2 text-right @max-sm:hidden">
                  {rupiahShort(r.closingBalance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Notice tone="muted">
          Jadwal belum dapat dihitung:{" "}
          {d.scheduleMissing.join(", ") || "data belum lengkap"}.
        </Notice>
      )}
      {upcoming.some((r) => r.estimatedRate) && (
        <Disclaimer>Tanda * = estimasi bunga mengambang.</Disclaimer>
      )}
      <MoreLink to="/my-kpr/amortization">Lihat jadwal amortisasi</MoreLink>
    </Panel>
  );
}

function RateChip({ m, floating }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-extrabold",
        floating ? "bg-warning-bg text-warning" : "bg-secondary text-primary",
      )}
    >
      {floating ? "Mengambang" : rateTypeLabel(m.currentRateType)}
    </span>
  );
}

function MyKprWidget({ m, d }) {
  const floating = d.mode === "floating";
  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[22px] leading-7 font-display">KPR Saya</h2>
        <Chip tone="ok">Aktif</Chip>
      </div>
      {/* Shorter cells keep the balance and drop the bank row, then the detail rows. */}
      <div className="flex items-center gap-3.5 [@container(max-height:24rem)]:hidden">
        <BankMark bank={m.bank} size="lg" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-base font-extrabold">
            {m.productName || "KPR Rumah Tinggal"}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {m.bankName} · {m.scheme === "sharia" ? "Syariah" : "Konvensional"}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 rounded-xl bg-opp-mute p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <div className="flex flex-col gap-0.5">
            <span className="text-[13px] text-muted-foreground">
              Sisa pokok
              {(m.outstandingEstimated || m.outstandingProjected) &&
                " (estimasi)"}
            </span>
            <span className="text-[1.5em] leading-[1.333] font-display tabular">
              {rupiah(m.outstandingPrincipal)}
            </span>
          </div>
          {m.originalPrincipal > 0 && (
            <span className="text-[13px] text-muted-foreground">
              dari {rupiah(m.originalPrincipal)}
            </span>
          )}
        </div>
        {d.paidRatio == null ? (
          <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
            Progres pelunasan belum diketahui.
            <Link
              to={progressGap(m, "home").to}
              className="flex min-h-11 items-center font-bold text-link underline"
            >
              {progressGap(m, "home").label}
            </Link>
          </span>
        ) : (
          <>
            <ProgressBar value={d.paidRatio * 100} label="Pokok lunas" />
            <span className="text-[13px] font-bold text-link">
              {percentProgress(d.paidRatio)} pokok lunas
            </span>
          </>
        )}
      </div>
      <SummaryRows
        className="[@container(max-height:34rem)]:hidden"
        rows={[
          {
            k: "Bunga saat ini",
            v: (
              <span className="flex items-center gap-2">
                {percentBps(d.rateBps)}
                <RateChip m={m} floating={floating} />
              </span>
            ),
          },
          {
            k: "Bunga tetap berakhir",
            v: floating
              ? "Sudah berakhir"
              : m.currentRateType === "fixed"
                ? dateShort(m.fixedUntil)
                : "Belum diketahui",
          },
          {
            k: "Sisa tenor",
            v: m.remainingTenorMonths
              ? `${tenorLabel(m.remainingTenorMonths)} lagi`
              : "Belum diisi",
          },
          {
            k: "Lokasi properti",
            v: m.property?.city || "Belum diisi",
          },
        ]}
      />
      <MoreLink to="/my-kpr/overview" className="mt-auto">
        Lihat perjalanan KPR
      </MoreLink>
    </Panel>
  );
}

function AgendaWidget({ d }) {
  const agenda = [
    {
      icon: CalendarDaysIcon,
      t: `Siapkan cicilan ${monthName(d.nextDue)}`,
      s: `${dateShort(d.nextDue)} · Pengingat aktif`,
      to: "/my-kpr/payment",
    },
    d.mode === "floating"
      ? {
          icon: ArrowLeftRightIcon,
          t: "Cek opsi untuk bunga mengambang",
          s: "Bandingkan biaya pindah dan waktu balik modal.",
          to: "/explore",
        }
      : d.daysUntilFixedEnd != null && {
          icon: ClockIcon,
          t: "Cek opsi sebelum bunga berubah",
          s: `Bunga tetap berakhir ${d.daysUntilFixedEnd} hari lagi.`,
          to: "/my-kpr/rate",
        },
    d.partialProperty && {
      icon: HouseIcon,
      t: "Lengkapi nilai properti",
      s: "Untuk menghitung ekuitas.",
      to: "/my-kpr/property",
    },
  ].filter(Boolean);
  return (
    <Panel className="gap-2">
      <h2 className="text-[24px] leading-8 font-display">Agenda terdekat</h2>
      <ul className="flex flex-col">
        {agenda.map((a) => (
          <li key={a.t} className="border-border not-first:border-t">
            <Link
              to={a.to}
              className="group flex min-h-14 items-center gap-3.5 rounded-md py-3"
            >
              <a.icon
                className="mt-0.5 size-5 shrink-0 self-start text-link"
                aria-hidden
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[15px] leading-5 font-bold underline-offset-4 group-hover:underline">
                  {a.t}
                </span>
                <span className="text-[13px] leading-5 text-muted-foreground">
                  {a.s}
                </span>
              </span>
              <ArrowUpRightIcon
                className="size-[18px] shrink-0 text-link"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// Small tile: the whole card links to the detail page; taller cells show one extra line.
export function StatWidget({ to, label, value, children }) {
  return (
    <Panel
      as={Link}
      to={to}
      className="gap-1.5 transition-shadow hover:shadow-card-hover"
    >
      <span className="flex items-center justify-between gap-2 text-[13px] font-extrabold text-muted-foreground">
        {label}
        <ChevronRightIcon className="size-4 shrink-0" aria-hidden />
      </span>
      <span className="text-[1.5em] leading-[1.333] font-display tabular @xs:text-[1.75em]">
        {value}
      </span>
      {children}
    </Panel>
  );
}

const TALL_ONLY = "hidden text-[13px] [@container(min-height:15rem)]:block";

function OutstandingWidget({ m }) {
  return (
    <StatWidget
      to="/my-kpr/overview"
      label={`Sisa pokok${m.outstandingEstimated || m.outstandingProjected ? " (estimasi)" : ""}`}
      value={rupiah(m.outstandingPrincipal)}
    >
      {m.originalPrincipal > 0 && (
        <>
          <span className="text-[13px] text-muted-foreground">
            dari {rupiah(m.originalPrincipal)}
          </span>
          <span className={cn(TALL_ONLY, "font-bold text-link")}>
            {rupiah(m.originalPrincipal - m.outstandingPrincipal)} sudah lunas
          </span>
        </>
      )}
    </StatWidget>
  );
}

function RateWidget({ m, d }) {
  const floating = d.mode === "floating";
  return (
    <StatWidget
      to="/my-kpr/rate"
      label="Bunga saat ini"
      value={
        <span className="flex flex-wrap items-center gap-2">
          {percentBps(d.rateBps)}
          <RateChip m={m} floating={floating} />
        </span>
      }
    >
      <span className="text-[13px] text-muted-foreground">
        {floating
          ? "Bunga tetap sudah berakhir"
          : m.currentRateType === "fixed"
            ? `Bunga tetap sampai ${dateShort(m.fixedUntil)}`
            : "Masa bunga tetap belum diketahui"}
      </span>
      {!floating && m.estimatedFloatingRateBps != null && (
        <span className={cn(TALL_ONLY, "text-muted-foreground")}>
          Estimasi bunga mengambang {percentBps(m.estimatedFloatingRateBps)}
        </span>
      )}
    </StatWidget>
  );
}

function ProgressWidget({ m, d }) {
  if (d.paidRatio == null) {
    const gap = progressGap(m, "home");
    return (
      <StatWidget to={gap.to} label="Progres pelunasan" value="Belum diketahui">
        <span className="text-[13px] font-bold text-link">{gap.label}</span>
      </StatWidget>
    );
  }
  return (
    <StatWidget
      to="/my-kpr/overview"
      label="Progres pelunasan"
      value={percentProgress(d.paidRatio)}
    >
      <ProgressBar value={d.paidRatio * 100} label="Pokok lunas" />
      <span className="text-[13px] text-muted-foreground">
        pokok sudah lunas
      </span>
    </StatWidget>
  );
}

export const WIDGET_VIEWS = {
  opportunity: OpportunityWidget,
  health: HealthWidget,
  nextPayment: NextPaymentWidget,
  amortization: AmortizationWidget,
  myKpr: MyKprWidget,
  agenda: AgendaWidget,
  outstanding: OutstandingWidget,
  rate: RateWidget,
  progress: ProgressWidget,
};
