import Image from "next/image";
import Link from "next/link";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";

export default function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col bg-foreground text-background">
      <header className="flex items-center justify-between px-6 py-6 sm:px-12">
        <span className="font-heading text-2xl">StudioAnju</span>
        <Link
          href={`${appUrl}/sign-in`}
          className="border border-background/40 px-5 py-2 text-sm tracking-wide transition-colors hover:bg-background hover:text-foreground"
        >
          Sign In
        </Link>
      </header>
      <section className="flex flex-1 flex-col justify-center px-6 pb-24 sm:px-12">
        <p className="rise mb-6 text-sm uppercase tracking-[0.3em] text-background/70">By Anju Designs</p>
        <h1 className="rise max-w-4xl text-5xl leading-[1.05] sm:text-7xl" style={{ animationDelay: "80ms" }}>
          Every room, from first brief to final delivery.
        </h1>
        <p className="rise mt-8 max-w-xl text-lg leading-relaxed text-background/80" style={{ animationDelay: "160ms" }}>
          One place for the brief, the inspiration, the sourcing, the renders and the client sign off.
        </p>
      </section>
      <footer className="flex items-center justify-between border-t border-background/15 px-6 py-6 text-sm text-background/70 sm:px-12">
        <Image src="/brand/anju-designs-logo-white.png" alt="Anju Designs" width={129} height={30} />
        <span>Brisbane, Australia</span>
      </footer>
    </main>
  );
}
