"use client";

import { ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { Autocomplete } from "@/components/ui/autocomplete";
import type { HelpArticle } from "@/content/help/registry";
import { rankSuggestions } from "@/lib/search/suggest";

export function HelpSearch({ articles }: { articles: HelpArticle[] }) {
  const id = useId();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return articles;
    return articles.filter((a) => {
      const haystack = `${a.title} ${a.summary} ${a.category} ${a.keywords.join(" ")}`.toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  }, [articles, query]);

  const categories = [...new Set(results.map((a) => a.category))];

  return (
    <div className="rise">
      <label htmlFor={id} className="sr-only">
        Search help articles
      </label>
      <div className="relative max-w-xl">
        <Search aria-hidden className="pointer-events-none absolute left-5 top-7 z-10 size-5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.6} />
        <Autocomplete
          id={id}
          type="search"
          value={query}
          onValueChange={setQuery}
          // Choosing an article title opens the article. Enter keeps the filtered list below.
          onPick={(s) => router.push(`/help/${s.id}`)}
          suggestions={(q) => rankSuggestions(articles, q, (a) => [a.title, ...a.keywords], 6).map((a) => ({ id: a.slug, label: a.title, detail: a.category }))}
          listLabel="Article titles"
          placeholder="Search help, for example sign in or logo"
          className="h-14 rounded-full bg-card pl-13 text-base shadow-[var(--shadow-soft)]"
        />
      </div>
      <p role="status" className="mt-3 px-1 text-sm text-muted-foreground">
        {results.length === 1 ? "1 article" : `${results.length} articles`}
      </p>

      {results.length === 0 ? (
        <p className="mt-8 max-w-xl rounded-2xl border border-dashed border-foreground/15 bg-background/60 px-6 py-8">
          Nothing matches that search. Try different words, or{" "}
          <Link href="/help/support" className="underline decoration-brand underline-offset-4">
            contact support
          </Link>
          .
        </p>
      ) : (
        categories.map((category) => (
          <section key={category} className="mt-12">
            <h2 className="text-[2rem] leading-tight">{category}</h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {results
                .filter((a) => a.category === category)
                .map((a) => (
                  <li key={a.slug}>
                    <Link href={`/help/${a.slug}`} className="card-link group flex h-full flex-col rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
                      <span className="flex items-start justify-between gap-4">
                        <span className="font-heading text-[1.45rem] leading-tight">{a.title}</span>
                        <ArrowUpRight aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-brand" />
                      </span>
                      <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{a.summary}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
