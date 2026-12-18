import type { Metadata } from "next";
import Image from "next/image";
import { Logo } from "@/components/brand/logo";
import Link from "next/link";
import { NO_INDEX, SITE_TITLE } from "@/lib/metadata";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";

// The public site lives at its own address, so this page stays out of search engines.
export const metadata: Metadata = { title: { absolute: SITE_TITLE }, robots: NO_INDEX };

// A holding page until the marketing site is built.
export default function HomePage() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-[#141311] text-[#f4f2ee]">
      <Image src="/brand/sign-in-room.jpg" alt="" fill priority sizes="100vw" className="object-cover opacity-90" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(20_19_17/0.6)_0%,rgb(20_19_17/0.1)_40%,rgb(20_19_17/0.85)_100%)]" />
      <header className="relative flex items-center justify-between px-6 py-6 sm:px-12">
        <Logo tone="light" className="h-9" />
        <Link href={`${appUrl}/sign-in`} className="rounded-full border border-[#f4f2ee]/50 px-6 py-2.5 text-sm font-medium backdrop-blur transition-colors hover:bg-[#f4f2ee] hover:text-[#141311]">
          Sign In
        </Link>
      </header>
      <section className="relative mt-auto px-6 pb-16 sm:px-12 sm:pb-20">
        <p className="rise eyebrow mb-6 text-[#f4f2ee]/85 [text-shadow:0_1px_14px_rgb(20_19_17/0.5)]">Interior Design, Brisbane</p>
        <h1 className="rise max-w-4xl text-6xl leading-[1.0] sm:text-8xl" style={{ animationDelay: "80ms" }}>
          Every room, from first brief to <em>final delivery.</em>
        </h1>
        <p className="rise mt-8 max-w-xl text-lg leading-relaxed text-[#f4f2ee]/80" style={{ animationDelay: "160ms" }}>
          One place for the brief, the inspiration, the sourcing, the renders and the client sign off.
        </p>
      </section>
    </main>
  );
}
