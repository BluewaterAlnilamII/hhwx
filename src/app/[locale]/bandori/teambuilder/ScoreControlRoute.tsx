import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, CircleAlert } from "lucide-react";
import type { BandoriTeamSearchResultCard } from "@/lib/bandori-team-search";
import type { ScoreControlResult } from "@/lib/bandori/team-builder/score-control";
import { getBandoriPowerDisplayValue } from "@/lib/bandori/power-display";
import { formatPointBonus, ResultFact, SupportBandDetails, TeamResultCard, type TeamResultCaption } from "./TeamResultCard";

export default function ScoreControlRoute({ result, caption, perfectRate, renderCard }: {
  result: ScoreControlResult;
  caption: TeamResultCaption;
  perfectRate: string;
  renderCard: (card: BandoriTeamSearchResultCard, slot?: number) => ReactNode;
}) {
  const t = useTranslations("bandori.teamBuilder.scoreControl");
  const labels = useTranslations("bandori.teamBuilder.labels");
  const errors = useTranslations("bandori.teamBuilder.errors");
  const format = useFormatter();
  if (result.status !== "found") {
    const done = result.status === "alreadyAtTarget";
    const Icon = done ? CheckCircle2 : CircleAlert;
    const proof = result.proof;
    return (
      <div role="status" className={`rounded-xl p-3 text-center text-sm font-semibold leading-6 ${done
        ? "bg-[var(--theme-color-semantic-success-background)] text-[var(--theme-color-semantic-success-foreground)]"
        : "bg-[var(--theme-color-semantic-warning-background)] text-[var(--theme-color-semantic-warning-foreground)]"}`}>
        <Icon aria-hidden="true" className="mr-1 inline h-4 w-4" />
        {result.reason === "invalid_data" ? errors("invalidSearchInput") : t(result.status)}
        {proof?.kind === "belowMinimum" ? <div>{t("belowMinimum", { gap: result.targetPt - result.currentPt, min: proof.minimumPt })}</div> : null}
      </div>
    );
  }
  return (
    <section aria-label={t("route")} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl font-bold text-[var(--theme-color-text-default)]">{labels("results")}</h2>
        <p role="status" className="text-sm font-semibold tabular-nums">{t("routeTotal", { start: result.currentPt, end: result.targetPt })}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-[var(--theme-color-text-muted)]">
        <span>{t("summary", { plays: result.plays, changes: result.changes, boost: result.fireUsed })}</span>
        {result.autoRemaining !== null && <span>{t("autoBudgetSummary", { used: result.autoUsed })}</span>}
      </div>
      <ol className="space-y-3">
        {result.segments.map((segment, index) => {
          const { areaItems, supportCards } = segment;
          const isAuto = segment.playMode === "auto";
          const previous = result.segments[index - 1];
          const sameTeam = previous && segment.cards.every((card, i) => card.cardInstanceKey === previous.cards[i]?.cardInstanceKey)
            && areaItems.selectedAreaItemIds.join(",") === previous.areaItems.selectedAreaItemIds.join(",");
          return (
            <li key={index}>
              <TeamResultCard indexLabel={t("step", { number: index + 1 })}
                title={t.rich("play", {
                  method: t(isAuto ? "autoLive" : "manualLive"), count: segment.plays, boost: segment.boost,
                  factor: (content) => <span className="inline-block">{content}</span>,
                })}
                caption={caption}
                metrics={[
                  { label: t("perPlay"), value: format.number(segment.ptPerPlay) },
                  { label: t("stageEnd"), value: format.number(segment.endPt) },
                  { label: labels("totalPower"), value: format.number(getBandoriPowerDisplayValue(segment.totalPower)) },
                  { label: labels("bonus"), value: formatPointBonus(segment.pointBonusRate) },
                ]}
                lineup={sameTeam ? <span className="col-span-full text-sm font-semibold text-[var(--theme-color-text-muted)]">{t("sameTeam")}</span>
                  : segment.cards.map((card, slot) => renderCard(card, slot))}>
                <div className="mt-3 grid grid-cols-2 gap-1 text-sm text-[var(--theme-color-text-muted)] sm:gap-3 lg:grid-cols-3">
                  <ResultFact label={t("scoreWindow")}>{segment.maxScore === null ? t("scoreAtLeast", { min: segment.minScore })
                    : t("range", { min: segment.minScore, max: segment.maxScore })}</ResultFact>
                  <ResultFact label={isAuto ? t("autoModelScore") : t("modelScore", { rate: perfectRate })}>{format.number(segment.modelScore)}</ResultFact>
                  {!sameTeam && <ResultFact label={labels("areaItemConfiguration")}>
                    {areaItems.bandKey ?? "–"} / {areaItems.attribute?.toUpperCase() ?? "–"} / {areaItems.parameter ? labels(areaItems.parameter) : "–"}
                  </ResultFact>}
                </div>
                {!sameTeam && supportCards.length > 0 && <SupportBandDetails power={segment.supportPower}>
                  {supportCards.map(card => renderCard(card))}
                </SupportBandDetails>}
              </TeamResultCard>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
