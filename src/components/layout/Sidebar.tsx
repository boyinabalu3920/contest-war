"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  FileStack,
  FlaskConical,
  FolderKanban,
  History,
  LayoutDashboard,
  PlusCircle,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "@/context/AppContext";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export const NAV_ITEMS = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Create New Case", href: "/cases/new", icon: PlusCircle },
  { label: "All Cases", href: "/cases", icon: FolderKanban },
  { label: "Document Management", href: "/documents", icon: FileStack },
  { label: "Analysis", href: "/analysis", icon: Sparkles },
  { label: "Testing Center", href: "/testing", icon: FlaskConical },
  { label: "Case History", href: "/history", icon: History },
  { label: "Settings", href: "/settings", icon: Settings },
] as const;

interface SidebarContentProps {
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}

export function SidebarContent({
  collapsed,
  onToggleCollapse,
  onNavigate,
}: SidebarContentProps) {
  const pathname = usePathname();
  const { setRulesOpen } = useApp();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/cases") {
      return (
        pathname === "/cases" ||
        (pathname.startsWith("/cases/") && pathname !== "/cases/new")
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200 select-none">
      {/* Brand */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-white/10 px-4",
          collapsed && "justify-center px-2"
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 min-w-0 focus-visible:ring-offset-navy-900"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 border border-white/15 text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="text-sm font-bold tracking-wider text-white truncate">
                CONTEXT WAR
              </p>
              <p className="text-[10px] font-medium uppercase tracking-widest text-slate-400 truncate">
                Eligibility Verification
              </p>
            </div>
          )}
        </Link>
      </div>

      {/* Nav links */}
      <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);

          const linkEl = (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors focus-visible:ring-offset-navy-900",
                active
                  ? "bg-white/12 text-white shadow-sm ring-1 ring-white/10"
                  : "text-slate-300 hover:bg-white/8 hover:text-white",
                collapsed && "justify-center px-2"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  active ? "text-blue-300" : "text-slate-400"
                )}
                aria-hidden="true"
              />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );

          if (collapsed) {
            return (
              <Tooltip key={item.href} delayDuration={150}>
                <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            );
          }

          return linkEl;
        })}
      </nav>

      {/* Bottom utilities */}
      <div className="border-t border-white/10 p-3 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            setRulesOpen(true);
            onNavigate?.();
          }}
          className={cn(
            "flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/8 hover:text-white",
            collapsed && "justify-center px-2"
          )}
        >
          <Scale className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
          {!collapsed && <span>Verification Rules</span>}
        </button>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "hidden lg:flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-white/8 hover:text-white",
              collapsed && "justify-center px-2"
            )}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
