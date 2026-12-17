import Heading from "@/components/Heading";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { BandoriTeamSearchResultCard } from "@/lib/bandori-team-search";
import type { ScoreControlResult } from "@/lib/bandori/team-builder/score-control";
import { getBandoriPowerDisplayValue } from "@/lib/bandori/power-display";
import { formatPointBonus, ResultFact, ResultFormation, SupportBandDetails, TeamResultCard, type TeamResultCaption } from "./TeamResultCard";

export default function ScoreControlRoute({ result, caption, perfectRate, renderCard }: {
  result: ScoreControlResult;
  caption: TeamResultCaption;
  perfectRate: string;
  renderCard: (card: BandoriTeamSearchResultCard, slot?: number) => ReactNode;
}) {
  const t = useTranslations("bandori.teamBuilder.scoreControl");
  const labels = useTranslations("bandori.teamBuilder.labels");
  const format = useFormatter();
  return (
    <section aria-label={t("route")} className="min-w-0 space-y-3">
      <div className="team-builder-content-inset flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <Heading as="h2" visualRole="section">{labels("results")}</Heading>
        <p role="status" className="text-sm font-semibold tabular-nums">{t("routeTotal", { start: result.currentPt, end: result.targetPt })}</p>
      </div>
      <div className="team-builder-content-inset flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-[var(--theme-color-text-muted)]">
        <span>{t("summary", { plays: result.plays, changes: result.changes, boost: result.fireUsed })}</span>
        {result.autoRemaining !== null && <span>{t("autoBudgetSummary", { used: result.autoUsed })}</span>}
      </div>
      <ol className="team-builder-route-steps space-y-3">
        {result.segments.map((segment, index) => {
          const { areaItems, supportCards, normalScore } = segment;
          const [min, max] = normalScore?.window ?? [segment.minScore, segment.maxScore];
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
                formation={sameTeam ? (
                  <div className="team-builder-formation mt-4">
                    <p className="team-builder-lineup team-builder-reused-lineup min-h-11 text-sm font-semibold text-[var(--theme-color-text-muted)]">
                      <span className="col-span-full place-self-center text-center">{t("sameTeam")}</span>
                    </p>
                  </div>
                ) : (
                  <ResultFormation cards={segment.cards.map((card, slot) => renderCard(card, slot))} areaItems={<>
                    {areaItems.bandKey ?? "–"} / {areaItems.attribute?.toUpperCase() ?? "–"} / {areaItems.parameter ? labels(areaItems.parameter) : "–"}
                  </>}>
                    {supportCards.length > 0 && <SupportBandDetails power={segment.supportPower}>
                      {supportCards.map(card => renderCard(card))}
                    </SupportBandDetails>}
                  </ResultFormation>
                )}>
                <dl className="team-builder-facts">
                  <ResultFact label={t("scoreWindow")}>{max === null ? t("scoreAtLeast", { min }) : t("range", { min, max })}</ResultFact>
                  <ResultFact label={isAuto ? t("autoModelScore") : t("modelScore", { rate: perfectRate })}>{format.number(normalScore?.modelScore ?? segment.modelScore)}</ResultFact>
                </dl>
              </TeamResultCard>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
