import { Link, useParams } from "react-router-dom";
import { ArrowRightIcon, SearchXIcon } from "lucide-react";
import { brand } from "@/brand/brand";
import { api } from "@/data/api";
import { useResource } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/AppShell";
import {
  Chip,
  Disclaimer,
  EmptyState,
  ErrorPanel,
  LoadingCards,
  PageSkeleton,
  Panel,
} from "@/components/shared/ui";
import { ArticleList } from "@/domains/home/HomePage";

export function ExplorePage() {
  const { data, error, loading, reload } = useResource(() => api.explore.get());
  const snap = useResource(() => api.dashboard.getSnapshot());
  const hasDraft = snap.data?.mortgages.some((m) => m.status === "draft");
  return (
    <>
      <PageHeader
        title="Jelajahi"
        subtitle={
          data?.hasActiveMortgage
            ? "Bandingkan pilihan untuk KPR yang sedang berjalan."
            : "Pelajari dulu sebelum memutuskan."
        }
      />
      {!data && loading && <LoadingCards count={3} />}
      {!data && error && <ErrorPanel onRetry={reload} />}
      {data && (
        <>
          {data.hasActiveMortgage ? (
            <Products data={data} />
          ) : (
            <Panel tone="mint" className="sm:p-8">
              <div className="flex flex-col items-start gap-5 md:flex-row md:items-center md:justify-between md:gap-8">
                <div className="flex max-w-[560px] flex-col gap-2">
                  <h2 className="text-[26px] leading-8 font-display sm:text-[30px] sm:leading-9">
                    Sudah punya KPR yang berjalan?
                  </h2>
                  <p className="text-sm leading-[22px] text-muted-foreground">
                    Tambahkan KPR kamu untuk membandingkan Take Over dan
                    Refinancing + Top-up.
                  </p>
                </div>
                <Button asChild variant="ink" className="shrink-0">
                  <Link to={hasDraft ? "/my-kpr" : "/monitoring/intro"}>
                    {hasDraft ? "Lanjutkan pengaturan" : "Pantau KPR saya"}
                    <ArrowRightIcon aria-hidden />
                  </Link>
                </Button>
              </div>
            </Panel>
          )}
          <Panel>
            <h2 className="pb-3 text-[24px] leading-8 font-display">
              Pelajari dulu
            </h2>
            {data.education.length ? (
              <ArticleList articles={data.education} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Belum ada artikel.
              </p>
            )}
          </Panel>
        </>
      )}
    </>
  );
}

function Products({ data }) {
  const s = data.signals;
  const o = data.opportunity;
  const products = [
    {
      key: "takeover",
      name: "Take Over",
      desc: "Bandingkan cicilan, biaya pindah, dan waktu balik modal.",
      art: brand.art.move,
      notes: [
        s?.floating && {
          tone: "warn",
          text: `Bunga tetap berakhir ${s.daysUntilFixedEnd} hari lagi`,
        },
        s?.opportunity && {
          tone: "ok",
          text: `${o.cheaperProgramCount} program lebih murah`,
        },
      ].filter(Boolean),
    },
    {
      key: "topup",
      name: "Refinancing + Top-up",
      desc: "Simulasikan dana tambahan dari estimasi nilai rumah.",
      art: brand.art.topup,
      notes: [],
    },
  ];
  return (
    <section className="flex flex-col gap-3" aria-label="Pilihan untuk KPR kamu">
      <ul className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {products.map((p) => (
          <li
            key={p.key}
            className="flex flex-col overflow-hidden rounded-card border border-border bg-card"
          >
            <img
              src={p.art}
              alt=""
              decoding="async"
              className="h-[160px] w-full bg-muted object-cover sm:h-[210px]"
            />
            <div className="flex flex-1 flex-col items-start gap-2 p-5 sm:p-6">
              <h2 className="text-[26px] leading-8 font-display sm:text-[30px] sm:leading-9">
                {p.name}
              </h2>
              <p className="text-sm leading-[22px] text-muted-foreground">
                {p.desc}
              </p>
              {p.notes.length > 0 && (
                <span className="flex flex-wrap gap-2 pt-1">
                  {p.notes.map((n) => (
                    <Chip key={n.text} tone={n.tone}>
                      {n.text}
                    </Chip>
                  ))}
                </span>
              )}
              <span className="flex-1" />
              <Button
                asChild
                variant="outline"
                size="md"
                className="min-w-[132px] justify-between"
              >
                <Link
                  to={`/optimize/start?mode=${p.key}`}
                  aria-label={`Mulai ${p.name}`}
                >
                  Mulai
                  <ArrowRightIcon aria-hidden />
                </Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {!o?.available && (
        <p className="text-xs text-muted-foreground">
          Peluang belum dapat diperbarui. Kamu tetap bisa menjalankan simulasi
          manual.
        </p>
      )}
    </section>
  );
}

export function EducationPage() {
  const { slug } = useParams();
  const { data, error, reload } = useResource(
    () => api.explore.article(slug),
    [slug],
  );
  if (error?.code === "RESOURCE_NOT_FOUND") {
    return (
      <EmptyState
        icon={SearchXIcon}
        title="Artikel tidak ditemukan"
        action={
          <Button asChild size="md">
            <Link to="/explore">Kembali ke Jelajahi</Link>
          </Button>
        }
      />
    );
  }
  if (error) return <ErrorPanel onRetry={reload} />;
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader
        title={data.title}
        subtitle={`${data.tag} · ${data.minutes} menit baca`}
        back="/explore"
      />
      <article className="flex max-w-[720px] flex-col gap-4 rounded-card border border-border bg-card p-5 text-base leading-7 text-foreground sm:p-8">
        {data.body.map((p) => (
          <p key={p.slice(0, 24)}>{p}</p>
        ))}
        <Disclaimer>
          Konten edukasi umum, bukan saran keuangan personal.
        </Disclaimer>
      </article>
    </>
  );
}
