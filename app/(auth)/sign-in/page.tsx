import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Logo } from "@/components/brand/logo";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { publicPage } from "@/lib/metadata";
import { ConnectionDetails, ConnectionDetailsPlaceholder } from "./connection-details";
import { SignInForm } from "./sign-in-form";

// Anyone may open this page, but there is nothing here for a search engine to list.
export const metadata: Metadata = publicPage({ title: "Sign In", description: "Sign in to your Studio Anju client portal with a code sent to your email, or with a passkey.", path: "/sign-in", index: false });

// The year for the copyright line, cached so the page can still be built ahead of time.
async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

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
      <section className="flex flex-col px-6 py-6 sm:px-10 lg:px-16 lg:py-8">
        <nav aria-label="Studio" className="flex items-center justify-between text-[13px] text-muted-foreground">
          <a href="https://studioanju.com.au" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft aria-hidden className="size-3.5" strokeWidth={1.7} />
            studioanju.com.au
          </a>
          <a href="https://studioanju.com.au/contact" className="hover:text-foreground">
            Need Help?
          </a>
        </nav>
        <div className="flex flex-1 items-center py-10 lg:py-12">
          <div className="rise w-full max-w-[22rem]">
            <SignInForm />
            <p className="mt-8 text-[13px] text-muted-foreground">
              Not working with us yet?{" "}
              <a href="https://studioanju.com.au/contact" className="font-medium text-foreground underline underline-offset-4">
                Start your project
              </a>
            </p>
          </div>
        </div>
        {/* What a careful person wants to know before typing an email address: this is secure, and what is recorded. */}
        <footer aria-label="Security and privacy" className="grid gap-4 border-t border-border pt-5">
          <Suspense fallback={<ConnectionDetailsPlaceholder />}>
            <ConnectionDetails />
          </Suspense>
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Each sign in is recorded with its time, IP address, device and approximate location, and codes expire after ten minutes. By signing in you agree to the{" "}
            <Link href="/terms" className="text-foreground underline underline-offset-4">
              Terms of Use
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-foreground underline underline-offset-4">
              Privacy Policy
            </Link>
            . Studio team? Sign in the same way.
          </p>
          <div className="flex flex-col gap-2 border-t border-border pt-4 text-[12px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>
              &copy; <CopyrightYear /> Studio Anju. All rights reserved.
            </p>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              <li>
                <Link href="/privacy" className="hover:text-foreground">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-foreground">
                  Terms of Use
                </Link>
              </li>
              <li>
                <a href="https://studioanju.com.au/contact" className="hover:text-foreground">
                  Contact
                </a>
              </li>
            </ul>
          </div>
        </footer>
      </section>
    </main>
  );
}
