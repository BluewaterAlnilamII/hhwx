"use client";

import { Activity, useState, type ReactNode } from "react";

export function useHasOpenedTab(open: boolean) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return open || opened;
}

export function RetainedTab({ visible, children }: { visible: boolean; children: ReactNode }) {
  const opened = useHasOpenedTab(visible);
  return opened ? <Activity mode={visible ? "visible" : "hidden"}>{children}</Activity> : null;
}
