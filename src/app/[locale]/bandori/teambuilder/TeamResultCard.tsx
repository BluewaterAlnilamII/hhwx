import Heading from "@/components/Heading";
import { DetailFieldLabel, DetailRow } from "@/components/DetailLayout";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

export type TeamResultCaption = { mode: string; eventType: string; liveType: string };

export function formatPointBonus(rate: number): string {
  const percent = rate * 100;
  return Number.isFinite(percent) ? `+${Math.round(percent * 10) / 10}%` : "-";
}

type ResultHeadingProps = {
  kind: "score" | "step";
  indexLabel: string;
  title: ReactNode;
  caption: TeamResultCaption;
};

export function ResultHeading({ kind, indexLabel, title, caption }: ResultHeadingProps) {
  return (
    <header className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1">
      <span className="text-base font-semibold text-[var(--theme-color-text-muted)]">{indexLabel}</span>
      <Heading as="h3" visualRole="subsection" className={cn("min-w-0 tabular-nums", kind === "score" && "text-xl leading-tight sm:text-2xl")}>{title}</Heading>
      <p className="col-start-2 flex flex-wrap gap-x-1 text-[13px] leading-5 text-[var(--theme-color-text-muted)]">
        <span>{caption.mode}</span>{" "}
        <span>/ {caption.eventType}</span>{" "}
        <span>/ {caption.liveType}</span>
      </p>
    </header>
  );
}

type ResultMetric = { label: string; value: ReactNode };

export function ResultMetrics({ metrics }: { metrics: ResultMetric[] }) {
  return (
    <dl className="team-builder-result-metrics" data-count={metrics.length}>
      {metrics.map(({ label, value }) => (
        <div key={label}>
          <DetailFieldLabel>{label}</DetailFieldLabel>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ResultAreaItems({ children }: { children: ReactNode }) {
  const t = useTranslations("bandori.teamBuilder.labels");
  return (
    <dl className="team-builder-result-area">
      <DetailRow label={t("areaItemConfiguration")} divided={false} className="flex flex-wrap gap-x-3 gap-y-1 sm:gap-x-3">
        {children}
      </DetailRow>
    </dl>
  );
}

export function ResultFormation({ cards, areaItems, children }: {
  cards: ReactNode;
  areaItems: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="team-builder-formation mt-4 grid grid-cols-1 gap-3">
      <div className="team-builder-lineup">{cards}</div>
      <ResultAreaItems>{areaItems}</ResultAreaItems>
      {children}
    </div>
  );
}

export function TeamResultCard({ metrics, formation, children, ...heading }: ResultHeadingProps & {
  metrics: ResultMetric[];
  formation: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="@container team-builder-result team-builder-inset">
      <div className="team-builder-result-layout">
        <div className="team-builder-result-primary min-w-0">
          <ResultHeading {...heading} />
          {formation}
        </div>
        <div className="team-builder-result-data">
          <ResultMetrics metrics={metrics} />
          {children}
        </div>
      </div>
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

export function ResultFact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <DetailRow label={label} divided={false}>{children}</DetailRow>;
}
