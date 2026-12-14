import { type ReactNode, useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import Heading from "@/components/Heading";
import type { AppLocale } from "@/i18n/routing";
import { formatLocalizedDateTime } from "@/lib/localized-format";
import type { TeamBuilderCardPreferences } from "./card-preferences";

function ChecklistItem({ label, detail }: { label: ReactNode; detail?: ReactNode }) {
  const id = useId();
  return (
    <label className="team-builder-card-option text-setting-label">
      <input type="checkbox" aria-labelledby={id} aria-describedby={detail ? `${id}-detail` : undefined} />
      <span id={id}>{label}</span>
      {detail && (
        <span id={`${id}-detail`} className="mt-0.5 block text-xs leading-5 text-[var(--theme-color-text-muted)]">
          {detail}
        </span>
      )}
    </label>
  );
}

export default function ScoreControlChecklist({ automatic, syncedAt, preferences }: {
  automatic: boolean;
  syncedAt?: string;
  preferences: TeamBuilderCardPreferences;
}) {
  const titleId = useId();
  const t = useTranslations("bandori.teamBuilder.scoreControl.checklist");
  const labels = useTranslations("bandori.teamBuilder.labels");
  const locale = useLocale() as AppLocale;
  const { ownedCardParameters: settings, temporaryCards } = preferences;
  const enabled = [];
  if (settings.maxLevelEpisodeTraining) enabled.push(t("maxLevelEpisodeTraining"));
  if (settings.maxMasterRank) enabled.push(t("maxMasterRank", { rarity: settings.maxMasterRankRarityThreshold }));
  if (settings.maxSkillLevel) enabled.push(t("maxSkillLevel", { rarity: settings.maxSkillLevelRarityThreshold }));
  if (settings.zeroMasterRankToOne) enabled.push(t("zeroMasterRankToOne"));

  return (
    <section aria-labelledby={titleId} className="team-builder-checklist grid w-full min-w-0 max-w-84 justify-self-center">
      <Heading id={titleId} as="h2" visualRole="subsection" className="mb-1 text-center">{t("title")}</Heading>
      {automatic ? (
        <ChecklistItem label={t("profile")}
          detail={syncedAt && labels("lastSynced", { date: formatLocalizedDateTime(syncedAt, locale, "") })} />
      ) : (
        <>
          <ChecklistItem label={t("areaItems")} />
          <ChecklistItem label={t("characterBonuses")} />
        </>
      )}
      {/* Keep each check local to the inputs it confirms, independent of calculation eligibility. */}
      <ChecklistItem
        key={JSON.stringify(settings)}
        label={t.rich("normalization", { phrase: text => <span className="inline-block max-w-full">{text}</span> })}
        detail={enabled.length > 0 && enabled.map((setting, index) => (
          <span key={setting} className="inline-block max-w-full align-top">
            {index === 0 ? t("enabled", { settings: setting }) : setting}
            {index < enabled.length - 1 && (locale === "zh-CN" ? "、" : ",\u00a0")}
          </span>
        ))}
      />
      {temporaryCards.length > 0 && (
        <ChecklistItem key={JSON.stringify(temporaryCards)} label={t("temporaryCards", { count: temporaryCards.length })} />
      )}
    </section>
  );
}
