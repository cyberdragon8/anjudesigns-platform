"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./theme-toggle";
import { isActive, navIcons, SignOutButton, type NavItem } from "./nav";

// The menu on phones and upright tablets. A button in the top bar opens a full screen panel with every
// section, who is signed in and Sign Out. It is a native dialog, so focus stays inside it while it is open
// and the back gesture or Escape closes it.
export function MobileMenu({ items, userName, roleLabel, studioName }: { items: NavItem[]; userName: string; roleLabel: string; studioName: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const close = () => dialog.current?.close();

  // Choosing a section closes the menu.
  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);

  return (
    <>
      <button type="button" aria-haspopup="dialog" className="-mr-2 inline-flex h-11 items-center gap-2 px-2 text-[15px] font-medium" onClick={() => dialog.current?.showModal()}>
        <Menu className="size-5" aria-hidden />
        Menu
      </button>
      <dialog ref={dialog} aria-label="Menu" className="m-0 h-dvh max-h-none w-screen max-w-none bg-sidebar p-0 text-sidebar-foreground backdrop:bg-foreground/30 open:flex open:flex-col">
        <div className="flex items-center justify-between border-b border-sidebar-border px-5 py-3">
          <div>
            <Logo tone="light" className="h-6" />
            <p className="mt-1 text-sm text-sidebar-foreground/55">{studioName}</p>
          </div>
          <button type="button" className="-mr-2 inline-flex h-11 items-center gap-2 px-2 text-[15px] font-medium" onClick={close}>
            <X className="size-5" aria-hidden />
            Close
          </button>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-5 py-2">
          <ul className="grid gap-1 py-2">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = navIcons[item.icon];
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={close}
                    className={cn("flex min-h-12 items-center gap-4 rounded-xl px-3 text-[19px]", active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/75")}
                  >
                    <Icon aria-hidden className={cn("size-5", active ? "text-brand-soft" : "text-sidebar-foreground/50")} strokeWidth={1.6} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t border-sidebar-border px-5 pt-4">
          <ThemeToggle />
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm">
          <p>
            <span className="font-medium">{userName}</span>
            <span className="block text-sidebar-foreground/55">{roleLabel}</span>
          </p>
          <SignOutButton />
        </div>
      </dialog>
    </>
  );
}
