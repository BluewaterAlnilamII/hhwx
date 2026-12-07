"use client";

import { useEffect, useMemo, useState } from "react";
import { getBandoriServerCode, type BandoriServer } from "@/lib/bandori-server";
import { MAX_AUTO_LIVES } from "@/lib/bandori/team-builder/score-control";
import { parseNonNegativeInteger } from "@/lib/bandori-numeric-input";

const DAY_MS = 86_400_000;
// 04:00 local in JP, TW and CN. The international server resets at 08:00 UTC.
const RESET_HOUR_UTC = { jp: 19, en: 8, tw: 20, cn: 20 } as const;

export function nextAutoReset(server: BandoriServer, now: number): number {
  const offset = RESET_HOUR_UTC[getBandoriServerCode(server)] * 3_600_000;
  return (Math.floor((now - offset) / DAY_MS) + 1) * DAY_MS + offset;
}

function readAllowance(key: string, expiresAt: number): string {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (saved?.expiresAt === expiresAt && Number.isInteger(saved.count) && saved.count >= 0 && saved.count <= MAX_AUTO_LIVES) {
      return String(saved.count);
    }
  } catch { /* Storage is optional. */ }
  return "";
}

export function useAutoAllowance(userId: string, profileKey: string, server: BandoriServer | null) {
  const key = userId && profileKey && server !== null
    ? `hhwx-bandori-teambuilder-auto-allowance:v1:${userId}:${profileKey}:${server}` : "";
  const [now, setNow] = useState(Date.now);
  const expiresAt = server === null ? 0 : nextAutoReset(server, now);
  const [drafts, setDrafts] = useState<Record<string, { text: string; expiresAt: number }>>({});
  const saved = useMemo(() => key ? readAllowance(key, expiresAt) : "", [key, expiresAt]);

  useEffect(() => {
    if (!key) return;
    const refresh = () => setNow(Date.now());
    const timer = window.setTimeout(refresh, Math.max(0, expiresAt - Date.now()));
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [key, expiresAt]);

  function update(text: string) {
    const timestamp = Date.now();
    const reset = server === null ? 0 : nextAutoReset(server, timestamp);
    setNow(timestamp);
    setDrafts(previous => ({ ...previous, [key]: { text, expiresAt: reset } }));
    const count = parseNonNegativeInteger(text);
    if (!key) return;
    try {
      if (text === "") window.localStorage.removeItem(key);
      else if (count !== null && count <= MAX_AUTO_LIVES) window.localStorage.setItem(key, JSON.stringify({ count, expiresAt: reset }));
    } catch { /* Keep the editable value when storage is unavailable. */ }
  }

  const draft = drafts[key];
  return [draft?.expiresAt === expiresAt ? draft.text : saved, update] as const;
}
