"use client";

import type { ReactElement } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";

export default function NoticeDialog({ message, children }: { message: string; children: ReactElement }) {
  const t = useTranslations("common.notice");
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="hhwx-profile-overlay fixed inset-0 z-1000 bg-[var(--theme-color-overlay-background)]" />
        <Dialog.Content
          className="hhwx-profile-dialog hhwx-floating-surface fixed left-1/2 top-1/2 z-1000 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl focus:outline-hidden">
          <Dialog.Title className="hhwx-notice-heading px-6 py-4 text-xl font-bold sm:px-7 sm:py-5 sm:text-2xl">
            {t("title")}
          </Dialog.Title>
          <div className="px-6 pt-5 pb-4 sm:px-7 sm:pt-6 sm:pb-5">
            <Dialog.Description className="text-base leading-7">{t("body", { message })}</Dialog.Description>
            <Dialog.Close asChild>
              <button type="button" className="hhwx-action-accent mt-4 ml-auto flex min-h-11 min-w-20 items-center justify-center rounded-full px-5 text-sm font-semibold">
                {t("acknowledge")}
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
