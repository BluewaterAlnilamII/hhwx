"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import FallingPatterns from "@/components/FallingPatterns";
import CharacterSelect from "@/components/CharacterSelect";
import GamePage from "@/components/GamePage";
import { useGameStore } from "@/store/useGameStore";
import { getSavedGame, type SavedGameData } from "@/hooks/useOthelloGame";
import { getCharacterById } from "@/lib/characters";
import { countPieces } from "@/lib/othello";

export default function OthelloPage() {
  const t = useTranslations("othello.resume");
  const { selectionStep, setCharactersById } = useGameStore();
  const isGameReady = selectionStep === "ready";

  const [savedGame, setSavedGame] = useState<SavedGameData | null>(null);
  const showResume = savedGame !== null;

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      const saved = getSavedGame();
      if (saved && saved.playerCharacterId && saved.aiCharacterId) {
        setSavedGame(saved);
      }
    });

    return () => window.cancelAnimationFrame(frameId);
  }, []);

  const handleResume = () => {
    if (savedGame && savedGame.playerCharacterId && savedGame.aiCharacterId) {
      setCharactersById(savedGame.playerCharacterId, savedGame.aiCharacterId);
    }
    setSavedGame(null);
  };

  const handleDecline = () => {
    localStorage.removeItem("hhwx-othello-game");
    setSavedGame(null);
  };

  const playerCharInfo = savedGame?.playerCharacterId
    ? getCharacterById(savedGame.playerCharacterId)
    : null;
  const aiCharInfo = savedGame?.aiCharacterId
    ? getCharacterById(savedGame.aiCharacterId)
    : null;
  const savedPieces = savedGame?.board ? countPieces(savedGame.board) : null;

  return (
    <main className="relative h-full">
      <FallingPatterns />

      {showResume && savedGame && (
        <div className="resume-overlay">
          <div className="resume-panel">
            <h2 className="mb-4 text-2xl font-extrabold">{t("title")}</h2>

            {playerCharInfo && aiCharInfo && (
              <div className="mb-4 flex justify-center gap-6">
                <div className="text-center">
                  <div className="mx-auto mb-1 h-14 w-14 overflow-hidden rounded-full border-2"
                    style={{ borderColor: playerCharInfo.color }}>
                    <Image
                      src={playerCharInfo.avatar}
                      alt={playerCharInfo.nameJp}
                      width={56}
                      height={56}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="text-sm font-bold text-[var(--theme-color-semantic-info-foreground)]">{t("you")}</div>
                  <div className="text-xs text-[var(--theme-color-text-muted)]">{playerCharInfo.nameJp}</div>
                </div>
                <div className="self-center text-lg font-light text-[var(--theme-color-text-muted)]">VS</div>
                <div className="text-center">
                  <div className="mx-auto mb-1 h-14 w-14 overflow-hidden rounded-full border-2"
                    style={{ borderColor: aiCharInfo.color }}>
                    <Image
                      src={aiCharInfo.avatar}
                      alt={aiCharInfo.nameJp}
                      width={56}
                      height={56}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="text-sm font-bold text-[var(--theme-color-semantic-danger-foreground)]">{t("opponent")}</div>
                  <div className="text-xs text-[var(--theme-color-text-muted)]">{aiCharInfo.nameJp}</div>
                </div>
              </div>
            )}

            {savedPieces && (
              <div className="mb-6 flex justify-center gap-6">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-4 rounded-full bg-linear-to-br from-gray-700 to-black" />
                  <span className="text-lg font-bold text-[var(--theme-color-text-default)]">{savedPieces.black}</span>
                </div>
                <span className="font-light text-[var(--theme-color-text-muted)]">:</span>
                <div className="flex items-center gap-2">
                  <div className="h-4 w-4 rounded-full border border-gray-400 bg-linear-to-br from-white to-gray-200" />
                  <span className="text-lg font-bold text-[var(--theme-color-text-default)]">{savedPieces.white}</span>
                </div>
              </div>
            )}

            <div className="flex justify-center gap-3">
              <button
                onClick={handleResume}
                className="hhwx-button rounded-xl bg-[var(--theme-color-action-accent-background)] px-6 py-2.5 text-sm font-semibold text-[var(--theme-color-action-accent-foreground)] transition hover:opacity-90"
              >
                {t("accept")}
              </button>
              <button
                onClick={handleDecline}
                className="hhwx-button hhwx-control rounded-xl border px-6 py-2.5 text-sm font-medium"
              >
                {t("decline")}
              </button>
            </div>
          </div>
        </div>
      )}

      {!showResume && (isGameReady ? <GamePage /> : <CharacterSelect />)}
    </main>
  );
}
