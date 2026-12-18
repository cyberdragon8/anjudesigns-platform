import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import Image from "next/image";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#141311] text-[#f4f2ee] lg:block">
        {/* A room furnished entirely from the studio's supplier catalogue, rendered by the platform. */}
        <Image src="/brand/sign-in-room.jpg" alt="" fill priority sizes="55vw" className="object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(20_19_17/0.55)_0%,rgb(20_19_17/0.05)_35%,rgb(20_19_17/0.15)_60%,rgb(20_19_17/0.8)_100%)]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="self-start">
            <Logo tone="light" className="h-10" />
            <p className="mt-2 pl-0.5 text-[11px] font-medium uppercase tracking-[0.22em] text-[#f4f2ee]/70">The Interior Design Studio Platform</p>
          </div>
          <div>
            <p className="max-w-lg font-heading text-6xl leading-[1.02]">
              Every room, from first brief to <em>final delivery.</em>
            </p>
            <p className="mt-5 max-w-md text-[15px] text-[#f4f2ee]/75">Rooms proposed from the pieces your suppliers have in stock, priced, rendered and ready to order.</p>
          </div>
        </div>
      </aside>
      <section className="flex items-center justify-center px-6 py-16">
        <div className="rise w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo className="h-9" />
            <p className="mt-2 pl-0.5 text-[11px] font-medium uppercase tracking-[0.22em] text-muted-foreground">The Interior Design Studio Platform</p>
          </div>
          <SignInForm />
        </div>
      </section>
    </main>
  );
}
