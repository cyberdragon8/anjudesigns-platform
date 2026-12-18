import { cookies } from "next/headers";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Suspense, type ReactNode } from "react";
import { CommandPalette, TopBarSearchButton } from "@/components/shell/command-palette";
import { MobileMenu } from "@/components/shell/mobile-menu";
import { type NavItem } from "@/components/shell/nav";
import { GROUPS_COOKIE, RAIL_COOKIE } from "@/components/shell/nav-cookies";
import { Sidebar } from "@/components/shell/sidebar";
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
  const [ctx, jar] = await Promise.all([requireContext(), cookies()]);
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
  // The command palette is for the studio. Clients never see it.
  const canSearch = can(actor, "projects.manage");
  const initials = ctx.user.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Sidebar
        items={items}
        userName={ctx.user.name}
        initials={initials}
        roleLabel={roleLabels[ctx.role]}
        studioName={ctx.studio.name}
        initialCollapsed={jar.get(RAIL_COOKIE)?.value === "collapsed"}
        initialClosed={(jar.get(GROUPS_COOKIE)?.value ?? "").split(",").filter(Boolean)}
        canSearch={canSearch}
      />

      {/* Phones and upright tablets get a top bar with a menu. Wider screens get the side menu. */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar px-5 py-2 text-sidebar-foreground lg:hidden">
        <Link href="/dashboard" className="py-2">
          <Logo tone="light" className="h-9" />
        </Link>
        <div className="flex items-center gap-1">
          {canSearch ? <TopBarSearchButton /> : null}
          <MobileMenu items={items} userName={ctx.user.name} roleLabel={roleLabels[ctx.role]} studioName={ctx.studio.name} />
        </div>
      </header>

      <main className="min-w-0 flex-1 px-5 pb-16 pt-8 sm:px-10 sm:pt-12 xl:px-14">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      {canSearch ? <CommandPalette /> : null}
    </div>
  );
}
