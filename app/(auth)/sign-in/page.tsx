import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { publicPage } from "@/lib/metadata";
import { SignInForm } from "./sign-in-form";

// Anyone may open this page, but there is nothing here for a search engine to list.
export const metadata: Metadata = publicPage({ title: "Sign In", description: "Sign in to your Studio Anju client portal with a code sent to your email, or with a passkey.", path: "/sign-in", index: false });

export default function SignInPage() {
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[1.15fr_1fr] lg:grid-rows-1">
      {/* On phones and tablets the room is a band across the top; on wide screens it fills the left side. */}
      <aside className="relative h-[34dvh] min-h-56 overflow-hidden bg-[#141311] text-[#f4f2ee] sm:h-[40dvh] lg:h-auto">
        {/* One of the studio's own finished projects, the same photography as the studio website. */}
        <Image src="/brand/sign-in-waverley.jpg" alt="" fill priority sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover object-[50%_40%]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(20_19_17/0.55)_0%,rgb(20_19_17/0.05)_35%,rgb(20_19_17/0.15)_60%,rgb(20_19_17/0.8)_100%)]" />
        <div className="relative flex h-full flex-col justify-between p-6 sm:p-10 lg:p-12">
          <div className="self-start">
            <Logo tone="light" className="h-8 lg:h-10" />
            <p className="mt-2 pl-0.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#f4f2ee]/80 lg:text-[11px] lg:tracking-[0.22em]">Client Portal</p>
          </div>
          <div>
            <p className="max-w-lg font-heading text-[2rem] leading-[1.05] sm:text-5xl lg:text-6xl lg:leading-[1.02]">
              Your project, <em>in one place.</em>
            </p>
            <p className="mt-5 hidden max-w-md text-[15px] text-[#f4f2ee]/80 lg:block">Presentations, approvals, documents and deliveries, shared with you as your home comes together.</p>
          </div>
        </div>
      </aside>
      <section className="flex items-start justify-center px-6 py-10 sm:py-14 lg:items-center lg:py-16">
        <div className="rise w-full max-w-sm">
          <SignInForm />
          <p className="mt-6 text-sm text-muted-foreground">
            Not working with us yet?{" "}
            <a href="https://studioanju.com.au/contact" className="font-medium text-foreground underline underline-offset-4">
              Start your project
            </a>
            .
          </p>
          {/* What a careful person wants to know before typing an email address: this is secure, and what is recorded. */}
          <aside aria-label="Security and privacy" className="mt-8 grid gap-4 border-t border-border pt-6">
            <div className="flex gap-3">
              <span aria-hidden className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground/70">
                <ShieldCheck className="size-4" strokeWidth={1.7} />
              </span>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">Secure Sign In.</span> Your connection is encrypted and codes expire after ten minutes. To protect your account, each sign in is recorded with its time, IP address, device and approximate location.
              </p>
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              By signing in you agree to the{" "}
              <Link href="/terms" className="font-medium text-foreground underline underline-offset-4">
                Terms of Use
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="font-medium text-foreground underline underline-offset-4">
                Privacy Policy
              </Link>
              . Studio team? Sign in the same way.
            </p>
          </aside>
        </div>
      </section>
    </main>
  );
}
