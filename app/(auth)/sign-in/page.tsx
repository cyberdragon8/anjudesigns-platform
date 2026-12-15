import type { Metadata } from "next";
import Image from "next/image";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="hidden flex-col justify-between bg-foreground p-12 text-background lg:flex">
        <span className="font-heading text-2xl">StudioAnju</span>
        <p className="max-w-md font-heading text-5xl leading-[1.08]">Every room, from first brief to final delivery.</p>
        <Image src="/brand/anju-designs-logo-white.png" alt="Anju Designs" width={129} height={30} />
      </aside>
      <section className="flex items-center justify-center px-6 py-16">
        <div className="rise w-full max-w-sm">
          <span className="font-heading text-2xl lg:hidden">StudioAnju</span>
          <SignInForm />
        </div>
      </section>
    </main>
  );
}
