"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import type { HelpArticle } from "@/content/help/registry";

export function HelpSearch({ articles }: { articles: HelpArticle[] }) {
  const id = useId();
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
    <div>
      <label htmlFor={id} className="sr-only">
        Search help articles
      </label>
      <Input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search help, for example sign in or logo" className="h-12 max-w-xl bg-card text-base" />
      <p role="status" className="mt-3 text-sm text-muted-foreground">
        {results.length === 1 ? "1 article" : `${results.length} articles`}
      </p>

      {results.length === 0 ? (
        <p className="mt-8">
          Nothing matches that search. Try different words, or{" "}
          <Link href="/help/support" className="underline underline-offset-4">
            contact support
          </Link>
          .
        </p>
      ) : (
        categories.map((category) => (
          <section key={category} className="mt-10">
            <h2 className="text-2xl">{category}</h2>
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {results
                .filter((a) => a.category === category)
                .map((a) => (
                  <li key={a.slug}>
                    <Link href={`/help/${a.slug}`} className="group block py-4">
                      <span className="font-medium group-hover:underline group-hover:underline-offset-4">{a.title}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{a.summary}</span>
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
