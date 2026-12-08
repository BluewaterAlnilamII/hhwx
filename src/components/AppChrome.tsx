"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Root as SidebarDialog } from "@radix-ui/react-dialog";
import SectionSidebarShell from "@/components/SectionSidebarShell";
import Toolbar from "@/components/Toolbar";
import MusicPlayerHost from "@/components/music-player/MusicPlayerHost";

interface AppChromeProps {
  children: ReactNode;
}

export default function AppChrome({ children }: AppChromeProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) setIsSidebarOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <SidebarDialog open={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
      <div className="relative flex min-h-screen min-h-svh flex-col pt-[var(--site-toolbar-height)]">
        <MusicPlayerHost />
        <div className="pointer-events-none fixed inset-0 z-250 overflow-clip">
          <Toolbar
            isSidebarOpen={isSidebarOpen}
            onToggleSidebar={() => setIsSidebarOpen((currentValue) => !currentValue)}
          />
        </div>
        <SectionSidebarShell onCloseMobileDrawer={() => setIsSidebarOpen(false)}>
          {children}
        </SectionSidebarShell>
      </div>
    </SidebarDialog>
  );
}
