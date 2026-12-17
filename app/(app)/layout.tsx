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
    { href: "/settings/security", label: "Security" },
    { href: "/help", label: "Help" },
  ];

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-5 py-8 lg:flex">
        <Link href="/dashboard" className="px-3 font-heading text-[28px] leading-none">
          Studio Anju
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

      {/* Phones and upright tablets get a top bar with a menu. Wider screens get the side menu. */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sidebar-border bg-sidebar px-5 py-2 lg:hidden">
        <Link href="/dashboard" className="font-heading text-2xl">
          Studio Anju
        </Link>
        <MobileMenu items={items} userName={ctx.user.name} roleLabel={roleLabels[ctx.role]} studioName={ctx.studio.name} />
      </header>

      <main className="min-w-0 flex-1 px-5 py-8 sm:px-10 sm:py-12">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
