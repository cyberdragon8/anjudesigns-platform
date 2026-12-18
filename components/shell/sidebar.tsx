"use client";

import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { isActive, navIcons, SignOutButton, type NavItem } from "./nav";
import { InboxBell } from "./inbox-bell";
import { GROUPS_COOKIE, RAIL_COOKIE } from "./nav-cookies";
import { SidebarSearchButton } from "./command-palette";
import { ThemeToggle } from "./theme-toggle";


function remember(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * The side menu on wide screens. It folds down to a slim strip of icons, and each section of links opens
 * and closes. Both choices are kept in cookies so the menu looks the same on the next page and next visit.
 */
export function Sidebar({
  items,
  userName,
  initials,
  roleLabel,
  studioName,
  initialCollapsed,
  initialClosed,
  inboxCount,
  canSearch = false,
}: {
  items: NavItem[];
  userName: string;
  initials: string;
  roleLabel: string;
  studioName: string;
  initialCollapsed: boolean;
  initialClosed: string[];
  /** New items in the inbox, or null for people who have no inbox. */
  inboxCount: number | null;
  /** Studio users get the Search button for the command palette. */
  canSearch?: boolean;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [closed, setClosed] = useState<string[]>(initialClosed);
  const groups = [...new Set(items.map((i) => i.group))];

  const toggleRail = () => {
    setCollapsed((c) => {
      remember(RAIL_COOKIE, c ? "open" : "collapsed");
      return !c;
    });
  };
  const toggleGroup = (group: string) => {
    setClosed((list) => {
      const next = list.includes(group) ? list.filter((g) => g !== group) : [...list, group];
      remember(GROUPS_COOKIE, next.join(","));
      return next;
    });
  };

  return (
    <aside
      data-collapsed={collapsed || undefined}
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto overflow-x-hidden bg-sidebar py-5 text-sidebar-foreground transition-[width] duration-300 ease-out lg:flex",
        collapsed ? "w-[76px] px-3" : "w-[236px] px-3.5",
      )}
    >
      <div className={cn("flex items-center", collapsed ? "flex-col gap-3" : "justify-between gap-2 pl-2")}>
        <Link href="/dashboard" className="block min-w-0">
          {collapsed ? (
            <LogoMark className="size-11" />
          ) : (
            <>
              <Logo tone="light" className="h-[30px]" />
            </>
          )}
        </Link>
        <div className={cn("flex shrink-0 items-center", collapsed ? "flex-col gap-3" : "gap-0.5")}>
          {inboxCount !== null ? <InboxBell count={inboxCount} placement="sidebar" /> : null}
          <button
            type="button"
            onClick={toggleRail}
            aria-label={collapsed ? "Open the side menu" : "Collapse the side menu"}
            aria-expanded={!collapsed}
            title={collapsed ? "Open the side menu" : "Collapse the side menu"}
            className="flex size-9 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/55 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            {collapsed ? <PanelLeftOpen aria-hidden className="size-[18px]" strokeWidth={1.6} /> : <PanelLeftClose aria-hidden className="size-[18px]" strokeWidth={1.6} />}
          </button>
        </div>
      </div>

      {canSearch ? (
        <div className="mt-6">
          <SidebarSearchButton collapsed={collapsed} />
        </div>
      ) : null}

      <nav aria-label="Main" className={cn(canSearch ? "mt-6" : "mt-8", "flex flex-1 flex-col", collapsed ? "gap-3" : "gap-4")}>
        {groups.map((group, gi) => {
          const open = collapsed || !closed.includes(group);
          const listId = `nav-${group.toLowerCase()}`;
          return (
            <div key={group}>
              {collapsed ? (
                gi > 0 ? <div aria-hidden className="mx-auto mb-3 h-px w-6 bg-sidebar-border" /> : null
              ) : (
                <button
                  type="button"
                  onClick={() => toggleGroup(group)}
                  aria-expanded={open}
                  aria-controls={listId}
                  className="group/sec flex h-7 pointer-coarse:h-10 w-full items-center justify-between rounded-md px-2.5 text-[0.64rem] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/45 transition-colors hover:text-sidebar-foreground/80"
                >
                  {group}
                  <ChevronDown aria-hidden className={cn("size-3.5 transition-transform duration-200", !open && "-rotate-90")} strokeWidth={2} />
                </button>
              )}
              <div className={cn("grid transition-[grid-template-rows] duration-300 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                <ul id={listId} className="flex min-h-0 flex-col gap-0.5 overflow-hidden" inert={!open}>
                  {items
                    .filter((i) => i.group === group)
                    .map((item) => {
                      const active = isActive(pathname, item.href);
                      const Icon = navIcons[item.icon];
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            title={collapsed ? item.label : undefined}
                            className={cn(
                              "group flex items-center rounded-xl text-[14px] transition-colors",
                              collapsed ? "mx-auto size-11 justify-center" : "gap-3 px-2.5 py-2 pointer-coarse:min-h-11",
                              active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                            )}
                          >
                            <Icon aria-hidden className={cn("size-[18px] shrink-0", active ? "text-brand-soft" : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground/80")} strokeWidth={1.6} />
                            <span className={collapsed ? "sr-only" : undefined}>{item.label}</span>
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </div>
            </div>
          );
        })}
      </nav>

      <div className={cn("mt-6", collapsed && "flex flex-col items-center gap-2")}>
        {collapsed ? (
          <>
            <ThemeToggle compact />
            <span title={`${userName}, ${roleLabel}, ${studioName}`} className="avatar flex size-10 items-center justify-center rounded-full font-heading text-[17px] text-white">
              <span aria-hidden>{initials}</span>
              <span className="sr-only">{userName}</span>
            </span>
            <SignOutButton icon className="text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground" />
          </>
        ) : (
          <div className="rounded-2xl bg-sidebar-accent p-2.5 ring-1 ring-white/[0.06]">
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="avatar flex size-9 shrink-0 items-center justify-center rounded-full font-heading text-[15px] text-white">
                {initials}
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-[13.5px] font-medium">{userName}</p>
                <p className="mt-0.5 truncate text-[11.5px] text-sidebar-foreground/55">{roleLabel}</p>
              </div>
              <SignOutButton icon className="-mr-1 text-sidebar-foreground/55 hover:bg-white/[0.07] hover:text-sidebar-foreground" />
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
              <span className="truncate pl-0.5 text-[11.5px] text-sidebar-foreground/45">{studioName}</span>
              <ThemeToggle labels={false} className="w-[108px] shrink-0 bg-black/30" />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
