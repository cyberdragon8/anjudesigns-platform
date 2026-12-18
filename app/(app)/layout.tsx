import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { MobileMenu } from "@/components/shell/mobile-menu";
import { NavLinks, SignOutButton, type NavItem } from "@/components/shell/nav";
import { can, roleLabels } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";

// The session is read at request time, so the signed-in shell streams in behind a Suspense boundary.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center font-heading text-2xl text-muted-foreground">Studio Anju</div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const ctx = await requireContext();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const items: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: "dashboard", group: "Work" },
    ...(can(actor, "projects.manage")
      ? [
          { href: "/projects", label: "Projects", icon: "projects", group: "Work" } as const,
          { href: "/clients", label: "Clients", icon: "clients", group: "Work" } as const,
        ]
      : []),
    ...(ctx.role === "client" ? [{ href: "/portal", label: "Presentations", icon: "presentations", group: "Work" } as const] : []),
    ...(can(actor, "suppliers.manage")
      ? [
          { href: "/catalogue", label: "Catalogue", icon: "catalogue", group: "Sourcing" } as const,
          { href: "/suppliers", label: "Suppliers", icon: "suppliers", group: "Sourcing" } as const,
        ]
      : []),
    ...(can(actor, "studio.manage_team") ? [{ href: "/settings/team", label: "Team", icon: "team", group: "Studio" } as const] : []),
    ...(can(actor, "studio.manage_branding") ? [{ href: "/settings/branding", label: "Branding", icon: "branding", group: "Studio" } as const] : []),
    ...(can(actor, "studio.manage_accounting") ? [{ href: "/settings/accounting", label: "Accounting", icon: "accounting", group: "Studio" } as const] : []),
    { href: "/settings/security", label: "Security", icon: "security", group: "Account" },
    { href: "/help", label: "Help", icon: "help", group: "Account" },
  ];
  const initials = ctx.user.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col overflow-y-auto bg-sidebar px-4 py-7 text-sidebar-foreground lg:flex">
        <Link href="/dashboard" className="px-3">
          <span className="block font-heading text-[30px] leading-none tracking-tight">
            Studio <em className="text-brand-soft">Anju</em>
          </span>
          <span className="mt-2 block text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-sidebar-foreground/45">Design Platform</span>
        </Link>
        <div className="mt-11 flex-1">
          <NavLinks items={items} />
        </div>
        <div className="mt-8 flex items-center gap-3 rounded-2xl bg-sidebar-accent px-3 py-3">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-foreground font-medium text-sidebar text-sm">
            {initials}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium">{ctx.user.name}</p>
            <p className="truncate text-sidebar-foreground/55">
              {roleLabels[ctx.role]}, {ctx.studio.name}
            </p>
          </div>
          <SignOutButton className="shrink-0 text-xs text-sidebar-foreground/70 hover:text-sidebar-foreground" />
        </div>
      </aside>

      {/* Phones and upright tablets get a top bar with a menu. Wider screens get the side menu. */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar px-5 py-2 text-sidebar-foreground lg:hidden">
        <Link href="/dashboard" className="font-heading text-[26px] leading-none">
          Studio <em className="text-brand-soft">Anju</em>
        </Link>
        <MobileMenu items={items} userName={ctx.user.name} roleLabel={roleLabels[ctx.role]} studioName={ctx.studio.name} />
      </header>

      <main className="min-w-0 flex-1 px-5 pb-16 pt-8 sm:px-10 sm:pt-12 xl:px-14">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
