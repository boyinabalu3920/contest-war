"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { SidebarContent } from "./Sidebar";
import { TopBar } from "./TopBar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { RulesPanel } from "@/components/common/RulesPanel";
import { ToastContainer } from "@/components/common/ToastContainer";
import { TooltipProvider } from "@/components/ui/tooltip";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <TooltipProvider delayDuration={200}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-md focus:bg-navy-800 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <div className="flex min-h-screen bg-background">
        {/* Desktop Sidebar */}
        <aside
          className={cn(
            "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:flex-col transition-all duration-200 border-r border-navy-800/40 no-print",
            collapsed ? "lg:w-[72px]" : "lg:w-64"
          )}
        >
          <SidebarContent
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
          />
        </aside>

        {/* Mobile Drawer Navigation */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="p-0 border-r-0 w-[272px]">
            <SheetTitle className="sr-only">Navigation menu</SheetTitle>
            <SidebarContent
              collapsed={false}
              onNavigate={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>

        {/* Main area */}
        <div
          className={cn(
            "flex flex-1 flex-col min-w-0 transition-all duration-200 print-full",
            collapsed ? "lg:pl-[72px]" : "lg:pl-64"
          )}
        >
          <TopBar onOpenMobileMenu={() => setMobileOpen(true)} />
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 px-3 py-5 sm:px-6 lg:px-8 max-w-[1440px] w-full min-w-0 mx-auto outline-none print-full"
          >
            {children}
          </main>
        </div>

        <RulesPanel />
        <ToastContainer />
      </div>
    </TooltipProvider>
  );
}
