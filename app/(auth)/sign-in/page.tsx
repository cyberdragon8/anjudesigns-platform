import type { Metadata } from "next";
import Image from "next/image";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-foreground text-background lg:block">
        {/* A room furnished entirely from the studio's supplier catalogue, rendered by the platform. */}
        <Image src="/brand/sign-in-room.jpg" alt="" fill priority sizes="55vw" className="object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(20_19_17/0.55)_0%,rgb(20_19_17/0.05)_35%,rgb(20_19_17/0.15)_60%,rgb(20_19_17/0.8)_100%)]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <p className="font-heading text-[34px] leading-none">
            Studio <em className="text-brand-soft">Anju</em>
          </p>
          <div>
            <p className="max-w-lg font-heading text-6xl leading-[1.02]">
              Every room, from first brief to <em>final delivery.</em>
            </p>
            <p className="mt-5 max-w-md text-[15px] text-background/75">Rooms proposed from the pieces your suppliers have in stock, priced, rendered and ready to order.</p>
          </div>
        </div>
      </aside>
      <section className="flex items-center justify-center px-6 py-16">
        <div className="rise w-full max-w-sm">
          <p className="mb-10 font-heading text-[34px] leading-none lg:hidden">
            Studio <em className="text-brand">Anju</em>
          </p>
          <SignInForm />
        </div>
      </section>
    </main>
  );
}
