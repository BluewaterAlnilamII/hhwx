"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { hasBandoriOfficialCnEventContent, resolveBandoriEventServerScheduleWindow } from "@/lib/bandori/events/region";
import type { BandoriEventSummary } from "@/lib/bandori/events/summary";
import { pickBandoriRegionalText, type BandoriServer } from "@/lib/bandori-server";
import type { MinimalEvent } from "./events/_tracker/types";
import { useBoundaryClock } from "./events/_tracker/useBoundaryClock";

function resolvePreferredEventName(
  event: Pick<BandoriEventSummary, "eventId" | "name">,
  server: BandoriServer,
  fallbackName: string,
): string {
  return pickBandoriRegionalText(
    [event.name.jp, event.name.en, event.name.tw, event.name.cn],
    server,
    server,
  ) ?? fallbackName;
}

function findBestEvent(events: MinimalEvent[], now: number): MinimalEvent | null {
  const withStart = events
    .filter((event): event is MinimalEvent & { startAt: number } => event.startAt !== null);

  const ongoing = withStart
    .filter((event) => event.endAt !== null && event.startAt <= now && now < event.endAt)
    .sort((left, right) => (left.endAt ?? 0) - (right.endAt ?? 0))[0];
  if (ongoing) {
    return ongoing;
  }

  const upcoming = withStart
    .filter((event) => event.startAt > now)
    .sort((left, right) => left.startAt - right.startAt)[0];
  if (upcoming) {
    return upcoming;
  }

  return withStart.sort((left, right) => right.startAt - left.startAt)[0] ?? null;
}

export function useBandoriEventChoices(events: BandoriEventSummary[], server: BandoriServer) {
  const t = useTranslations("bandori.events.common");
  const allEvents = useMemo<MinimalEvent[]>(() => {
    return events
      .map((event) => {
        const scheduleWindow = resolveBandoriEventServerScheduleWindow(event, server);

        return {
          id: event.eventId,
          eventType: event.eventType,
          name: resolvePreferredEventName(
            event,
            server,
            t("eventFallback", { eventId: event.eventId }),
          ),
          startAt: scheduleWindow.startAt,
          endAt: scheduleWindow.endAt,
          hasCn: hasBandoriOfficialCnEventContent(event),
          hasJp: Boolean(event.name.jp.trim()),
        };
      })
      .sort((left, right) => right.id - left.id);
  }, [events, server, t]);

  const eventScheduleBoundaries = useMemo(
    () => allEvents.flatMap((event) => {
      const boundaries: number[] = [];

      if (event.startAt !== null) {
        boundaries.push(event.startAt);
      }

      if (event.endAt !== null) {
        boundaries.push(event.endAt + 1);
      }

      return boundaries;
    }),
    [allEvents],
  );

  const eventScheduleNow = useBoundaryClock(eventScheduleBoundaries);

  const recommendedEventId = useMemo(
    () => findBestEvent(allEvents, eventScheduleNow)?.id ?? null,
    [allEvents, eventScheduleNow],
  );

  return { allEvents, recommendedEventId, eventScheduleNow };
}
