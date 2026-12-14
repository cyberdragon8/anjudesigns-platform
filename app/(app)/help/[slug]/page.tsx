import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticle } from "@/content/help/registry";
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
  if (!article || (article.audience === "studio" && ctx.role === "client") || (article.audience === "client" && ctx.role !== "client")) notFound();

  const { default: Content } = await import(`@/content/help/${article.slug}.mdx`);

  return (
    <article className="rise">
      <Link href="/help" className="text-sm underline underline-offset-4">
        Help Centre
      </Link>
      <p className="mt-8 text-sm uppercase tracking-[0.2em] text-brand">{article.category}</p>
      <h1 className="mt-2 max-w-3xl text-4xl sm:text-5xl">{article.title}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">{article.summary}</p>
      <div className="prose-help mt-8 border-t border-border pt-8">
        <Content />
      </div>
      <p className="mt-12 border-t border-border pt-6 text-sm text-muted-foreground">
        Still stuck?{" "}
        <Link href="/help/support" className="text-foreground underline underline-offset-4">
          Contact support
        </Link>
        .
      </p>
    </article>
  );
}
