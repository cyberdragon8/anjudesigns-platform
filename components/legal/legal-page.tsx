import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { AppFooter } from "@/components/shell/app-footer";

/** A plain, readable page for the privacy policy and terms, open to anyone. */
export function LegalPage({ title, updated, intro, children }: { title: string; updated: string; intro: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh px-5 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between py-8">
          <Link href="/" aria-label="Studio Anju home">
            <Logo className="h-7" />
          </Link>
          <Link href="/sign-in" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Sign In
          </Link>
        </header>
        <main className="pb-10 pt-8">
          <p className="eyebrow">Last updated {updated}</p>
          <h1 className="mt-4 text-5xl sm:text-6xl">{title}</h1>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{intro}</p>
          <div className="prose-help mt-10 max-w-none rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10">{children}</div>
        </main>
        <AppFooter audience="public" className="mt-10" />
      </div>
    </div>
  );
}
