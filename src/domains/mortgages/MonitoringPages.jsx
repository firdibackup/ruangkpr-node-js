import { Navigate, useNavigate } from "react-router-dom";
import { CheckIcon, FileXIcon, ShieldCheckIcon } from "lucide-react";
import { api } from "@/data/api";
import { useResource } from "@/lib/hooks";
import { brand } from "@/brand/brand";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/AppShell";
import { ErrorPanel, PageSkeleton, Panel } from "@/components/shared/ui";
import { setupStepOf } from "./setupMeta";

export function MonitoringIntro() {
  const navigate = useNavigate();
  const {
    data: snap,
    error,
    reload,
  } = useResource(() => api.dashboard.getSnapshot());
  if (!snap) return error ? <ErrorPanel onRetry={reload} /> : <PageSkeleton />;
  const active = snap.mortgages.find((m) => m.status === "active");
  if (active) return <Navigate to="/my-kpr/overview" replace />;
  const draft = snap.mortgages.find((m) => m.status === "draft");
  // The draft is created by the first save in the wizard, so backing out of step 1 leaves nothing behind.
  const start = () => navigate(`/monitoring/setup/${draft ? setupStepOf(draft) : 1}`);

  return (
    <>
      <PageHeader
        title="Pantau KPR"
        subtitle="Untuk KPR yang sudah berjalan"
        back="/"
      />
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <Panel className="gap-5 sm:p-8">
          <h2 className="text-[32px] leading-10 font-display text-balance">
            Cicilan, bunga, dan sisa pokok dalam satu tempat
          </h2>
          <p className="text-[15px] text-muted-foreground">Tambahkan data KPR untuk:</p>
          <ul className="flex flex-col gap-3">
            {[
              "Mendapat pengingat pembayaran",
              "Tahu lebih awal sebelum bunga berubah",
              "Melihat progres dan sisa KPR",
              "Melihat jadwal amortisasi",
              "Menjalankan simulasi produk lain",
            ].map((t) => (
              <li
                key={t}
                className="flex items-center gap-3 text-[15px] font-semibold"
              >
                <span
                  className="flex size-[26px] items-center justify-center rounded-full bg-success-bg text-success"
                  aria-hidden
                >
                  <CheckIcon className="size-[15px]" strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <p className="text-[13px] leading-5 text-muted-foreground">
            2 langkah: data KPR lalu pengingat. Penghasilan dan data properti
            bisa dilengkapi nanti.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Button onClick={start}>
              {draft ? "Lanjutkan pengaturan" : "Tambahkan KPR"}
            </Button>
            <Button variant="ghost" onClick={() => navigate("/")}>
              Kembali
            </Button>
          </div>
        </Panel>
        <Panel tone="soft" className="gap-0 overflow-hidden p-0 sm:p-0">
          <img
            src={brand.art.rate}
            alt=""
            width={1200}
            height={800}
            decoding="async"
            className="h-[200px] w-full object-cover object-[60%_30%] lg:h-auto lg:min-h-[280px] lg:flex-1"
          />
          <div className="flex flex-col gap-3.5 p-6">
          {[
            [
              ShieldCheckIcon,
              "Data yang kamu masukkan tidak akan dikirim ke bank sampai kamu memilih “Ajukan Sekarang”.",
            ],
            [FileXIcon, "Tidak perlu upload dokumen"],
          ].map(([Icon, text]) => (
            <div key={text} className="flex items-start gap-3">
              <Icon
                className="mt-0.5 size-5 shrink-0 text-link"
                aria-hidden
              />
              <span className="text-sm leading-[21px] text-foreground">{text}</span>
            </div>
          ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
