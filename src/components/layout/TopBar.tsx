"use client";

import Link from "next/link";
import {
  Bell,
  CheckCheck,
  Menu,
  Moon,
  Scale,
  Settings,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { GlobalSearch } from "./GlobalSearch";
import { useApp } from "@/context/AppContext";
import { formatDate } from "@/utils/format";

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const {
    activity,
    unreadActivityCount,
    markAllActivityRead,
    settings,
    updateSettings,
    setRulesOpen,
  } = useApp();

  const toggleTheme = () => {
    updateSettings(
      {
        ...settings,
        preferences: {
          ...settings.preferences,
          theme: settings.preferences.theme === "dark" ? "light" : "dark",
        },
      },
      { silent: true }
    );
  };

  const initials = settings.profile.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "CW";

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b bg-card/95 px-4 sm:px-6 backdrop-blur supports-[backdrop-filter]:bg-card/80 no-print">
      {/* Left: mobile menu + mobile brand + search */}
      <div className="flex flex-1 items-center gap-3 min-w-0">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden shrink-0"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <Link
          href="/"
          className="hidden min-[380px]:flex lg:hidden items-center gap-2 shrink-0 pr-1"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-navy-800 text-white">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="hidden sm:inline text-sm font-bold tracking-wider text-foreground">
            CONTEXT WAR
          </span>
        </Link>

        <div className="flex-1 min-w-0">
          <GlobalSearch />
        </div>
      </div>

      {/* Right actions */}
      <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setRulesOpen(true)}
          className="hidden md:inline-flex text-muted-foreground hover:text-foreground"
        >
          <Scale className="h-4 w-4" />
          Rules
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={
            settings.preferences.theme === "dark"
              ? "Switch to light theme"
              : "Switch to dark theme"
          }
          className="text-muted-foreground hover:text-foreground"
        >
          {settings.preferences.theme === "dark" ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </Button>

        {/* Notifications dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Notifications"
              className="relative text-muted-foreground hover:text-foreground"
            >
              <Bell className="h-4 w-4" />
              {unreadActivityCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadActivityCount > 9 ? "9+" : unreadActivityCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between border-b px-3 py-2.5">
              <span className="text-xs font-semibold text-foreground">
                Recent Activity
              </span>
              {unreadActivityCount > 0 && (
                <button
                  type="button"
                  onClick={markAllActivityRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-navy-700 hover:underline dark:text-navy-300"
                >
                  <CheckCheck className="h-3 w-3" />
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto divide-y">
              {activity.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                  No recent activity yet.
                </p>
              ) : (
                activity.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className={`px-3 py-2.5 text-xs ${
                      !item.read ? "bg-navy-50/50 dark:bg-navy-900/30" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground truncate">
                        {item.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {formatDate(item.timestamp, "relative")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-muted-foreground line-clamp-2">
                      {item.description}
                    </p>
                    {item.href && (
                      <Link
                        href={item.href}
                        onClick={() => {
                          markAllActivityRead();
                        }}
                        className="mt-1 inline-block text-[11px] font-medium text-navy-700 hover:underline dark:text-navy-300"
                      >
                        Open →
                      </Link>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="border-t px-3 py-2 text-center">
              <Link
                href="/history"
                className="text-xs font-medium text-navy-700 hover:underline dark:text-navy-300"
              >
                View full case history
              </Link>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User profile menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              aria-label="User profile menu"
              className="flex items-center gap-2 pl-1.5 pr-2.5 h-9"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-800 text-[11px] font-semibold text-white dark:bg-navy-500">
                {initials}
              </span>
              <span className="hidden xl:block text-left leading-tight">
                <span className="block text-xs font-semibold text-foreground max-w-[120px] truncate">
                  {settings.profile.name}
                </span>
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-semibold text-foreground truncate">
                {settings.profile.name}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {settings.profile.email}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <User className="h-4 w-4" />
                Profile & Preferences
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings#integration">
                <Settings className="h-4 w-4" />
                n8n Integration
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setRulesOpen(true)}>
              <Scale className="h-4 w-4" />
              Verification Rules
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
