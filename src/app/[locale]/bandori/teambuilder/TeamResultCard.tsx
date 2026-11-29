import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

export type TeamResultCaption = { mode: string; eventType: string; liveType: string };

export function formatPointBonus(rate: number): string {
  const percent = rate * 100;
  return Number.isFinite(percent) ? `+${Math.round(percent * 10) / 10}%` : "-";
}

export function TeamResultCard({ indexLabel, title, caption, metrics, lineup, children }: {
  indexLabel: string;
  title: ReactNode;
  caption: TeamResultCaption;
  metrics: { label: string; value: ReactNode }[];
  lineup: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="@container rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4 shadow-xs">
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:flex-wrap @2xl:items-start @2xl:justify-between">
        <div className="flex min-w-0 items-baseline gap-2 @sm:gap-4 @2xl:basis-64 @2xl:grow">
          <span className="shrink-0 whitespace-nowrap text-base font-bold tabular-nums text-[var(--theme-color-text-default)] @sm:text-lg @2xl:min-w-12 @2xl:text-right">{indexLabel}</span>
          <div className="min-w-0">
            <h3 className="text-lg leading-snug font-bold text-balance break-keep text-[var(--theme-color-text-default)] @sm:text-xl">{title}</h3>
            <div className="mt-1 flex flex-wrap gap-x-1 text-xs font-semibold text-[var(--theme-color-text-muted)]">
              <span>{caption.mode}</span>{" "}
              <span>/ {caption.eventType}</span>{" "}
              <span>/ {caption.liveType}</span>
            </div>
          </div>
        </div>
        <dl className={`grid gap-x-3 gap-y-2 text-xs @2xl:flex @2xl:gap-2 @2xl:text-center ${
          metrics.length === 4 ? "grid-cols-[repeat(2,minmax(max-content,1fr))] @sm:grid-cols-[repeat(4,minmax(max-content,1fr))]" : "grid-cols-3 @md:grid-cols-5"
        }`}>
          {metrics.map(({ label, value }) => (
            <div key={label} className="flex flex-col @2xl:px-3 @2xl:py-2">
              <dt className="grow font-semibold text-[var(--theme-color-text-muted)]">{label}</dt>
              <dd className="mt-1 whitespace-nowrap font-bold tabular-nums text-[var(--theme-color-text-default)]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-4 grid grid-cols-[repeat(5,minmax(0,3.5rem))] items-start gap-x-1.5 gap-y-2 max-sm:[&>article]:aspect-square max-sm:[&>article]:size-full sm:flex sm:flex-wrap sm:gap-2">{lineup}</div>
      {children}
    </article>
  );
}

export function SupportBandDetails({ power, children }: { power: number; children: ReactNode }) {
  const t = useTranslations("bandori.teamBuilder.labels");
  return (
    <details className="mt-2 text-sm">
      <summary className="w-fit cursor-pointer font-semibold">
        {t("supportBandSummary", { power: Math.floor(power), points: Math.floor(power / 3000) })}
      </summary>
      <div className="mt-2 flex flex-wrap items-start gap-2">{children}</div>
    </details>
  );
}

export function ResultFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-[var(--theme-color-panel-background)] p-3">
      <div className="font-semibold text-[var(--theme-color-text-default)]">{label}</div>
      <div className="mt-1 tabular-nums">{children}</div>
    </div>
  );
}
