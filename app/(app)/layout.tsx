import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { NavLinks, SignOutButton, type NavItem } from "@/components/shell/nav";
import { can, roleLabels } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";

// The session is read at request time, so the signed-in shell streams in behind a Suspense boundary.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center font-heading text-2xl text-muted-foreground">AnjuStudio</div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const ctx = await requireContext();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const items: NavItem[] = [
    { href: "/dashboard", label: "Dashboard" },
    ...(can(actor, "projects.manage")
      ? [
          { href: "/projects", label: "Projects" },
          { href: "/clients", label: "Clients" },
        ]
      : []),
    ...(ctx.role === "client" ? [{ href: "/portal", label: "Presentations" }] : []),
    ...(can(actor, "suppliers.manage")
      ? [
          { href: "/catalogue", label: "Catalogue" },
          { href: "/suppliers", label: "Suppliers" },
        ]
      : []),
    ...(can(actor, "studio.manage_team") ? [{ href: "/settings/team", label: "Team" }] : []),
    ...(can(actor, "studio.manage_branding") ? [{ href: "/settings/branding", label: "Branding" }] : []),
    ...(can(actor, "studio.manage_accounting") ? [{ href: "/settings/accounting", label: "Accounting" }] : []),
    { href: "/help", label: "Help" },
  ];

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-5 py-8 md:flex">
        <Link href="/dashboard" className="px-3 font-heading text-[28px] leading-none">
          AnjuStudio
        </Link>
        <p className="mt-2 px-3 text-sm text-muted-foreground">{ctx.studio.name}</p>
        <div className="mt-10 flex-1">
          <NavLinks items={items} orientation="vertical" />
        </div>
        <div className="border-t border-sidebar-border px-3 pt-5 text-sm">
          <p className="font-medium">{ctx.user.name}</p>
          <p className="mb-3 text-muted-foreground">{roleLabels[ctx.role]}</p>
          <SignOutButton />
        </div>
      </aside>

      <header className="border-b border-sidebar-border bg-sidebar md:hidden">
        <div className="flex items-center justify-between px-4 pt-4">
          <Link href="/dashboard" className="font-heading text-2xl">
            AnjuStudio
          </Link>
          <SignOutButton />
        </div>
        <div className="px-1 pt-2">
          <NavLinks items={items} orientation="horizontal" />
        </div>
      </header>

      <main className="flex-1 px-5 py-8 sm:px-10 sm:py-12">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
