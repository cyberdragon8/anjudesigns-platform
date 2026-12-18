import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticle } from "@/content/help/registry";
import { Panel } from "@/components/ui/panel";
import { requireContext } from "@/lib/auth/session";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const article = getArticle((await params).slug);
  return { title: article ? article.title : "Help" };
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await requireContext();
  const article = getArticle((await params).slug);
  if (!article || (article.audience === "studio" && ctx.role === "client")) notFound();

  const { default: Content } = await import(`@/content/help/${article.slug}.mdx`);

  return (
    <article className="rise">
      <Link href="/help" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" />
        Help Centre
      </Link>
      <header className="mb-10 mt-8">
        <p className="eyebrow">{article.category}</p>
        <h1 className="mt-4 max-w-3xl text-[2.75rem] sm:text-6xl">{article.title}</h1>
        <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted-foreground">{article.summary}</p>
      </header>
      <Panel className="max-w-4xl" bodyClassName="sm:px-10 sm:pb-10 sm:pt-9">
        {/* Diagrams use the panel's full width. Running text keeps a comfortable line length. */}
        <div className="prose-help !max-w-none [&>h2]:max-w-[68ch] [&>ol]:max-w-[68ch] [&>p]:max-w-[68ch] [&>ul]:max-w-[68ch]">
          <Content />
        </div>
      </Panel>
      <p className="mt-8 max-w-4xl px-1 text-sm text-muted-foreground">
        Still stuck?{" "}
        <Link href="/help/support" className="text-foreground underline decoration-brand underline-offset-4">
          Contact support
        </Link>
        .
      </p>
    </article>
  );
}
