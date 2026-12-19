"use client";

import { ArrowRight, BookOpen, Clock, GraduationCap, LifeBuoy, Search, X } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import type { HelpArticle } from "@/content/help/registry";
import type { HelpTask } from "@/content/help/tasks";
import type { CapturedStep, LearnRole } from "@/content/learn/types";
import { Shot } from "@/components/learn/shot";
import { findHelp } from "@/lib/help/find";
import { cn } from "@/lib/utils";

type Picture = CapturedStep | null;
export type TaskTile = HelpTask & { shot: Picture };
export type FlowStop = { label: string; article: string; shot: Picture };

const heading = "text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground";

/** A picture of the screen a task happens on, with its name and how long it takes. */
function TaskCard({ task, compact }: { task: TaskTile; compact?: boolean }) {
  return (
    <Link href={`/help/${task.article}`} className="card-link group flex h-full flex-col rounded-2xl bg-card p-3 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
      <Shot shot={task.shot ?? undefined} alt="" icon="compass" markers={false} zoom className="rounded-lg shadow-none" />
      <span className={cn("mt-3 flex items-start justify-between gap-3 px-1", compact && "mt-2")}>
        <span className="font-heading text-lg leading-snug">{task.title}</span>
        <ArrowRight aria-hidden className="mt-1.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
      </span>
      <span className="mt-1 flex items-center gap-1.5 px-1 pb-1 text-xs text-muted-foreground">
        <Clock aria-hidden className="size-3.5" strokeWidth={1.7} />
        {task.minutes} min
      </span>
    </Link>
  );
}

/**
 * The Help Centre home for the studio: one question front and centre with instant answers, the most common
 * jobs as pictures, the path a project takes, and a way into Learn. Clients get the search and their articles.
 */
export function HelpHome({ tasks, flow, articles, role }: { tasks: TaskTile[]; flow: FlowStop[]; articles: HelpArticle[]; role: LearnRole | null }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const results = useMemo(() => findHelp(query, { tasks, articles, role }), [query, tasks, articles, role]);
  const searching = query.trim().length > 0;
  const found = results.tasks.length + results.articles.length + results.lessons.length;
  const categories = [...new Set(articles.map((a) => a.category))];

  return (
    <div className="pb-6">
      <section aria-labelledby={`${id}-q`} className="rise mx-auto max-w-3xl pt-2 text-center">
        <p className="eyebrow">Help Centre</p>
        <h1 id={`${id}-q`} className="mt-3 text-[2.25rem] leading-tight sm:text-[2.75rem]">
          What Do You Want to Do?
        </h1>
        <div className="relative mx-auto mt-6 max-w-2xl">
          <Search aria-hidden className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.6} />
          <label htmlFor={`${id}-input`} className="sr-only">
            Search help
          </label>
          <input
            id={`${id}-input`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            maxLength={100}
            placeholder="For example, send a proposal"
            className="h-16 w-full rounded-2xl bg-card pl-14 pr-14 text-lg shadow-[var(--shadow-lift)] outline-none ring-1 ring-foreground/10 placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
          />
          {searching ? (
            <button type="button" onClick={() => setQuery("")} className="absolute right-3 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <X aria-hidden className="size-4" />
              <span className="sr-only">Clear the search</span>
            </button>
          ) : null}
        </div>
        <p role="status" className="sr-only">
          {searching ? `${found} ${found === 1 ? "answer" : "answers"}` : ""}
        </p>
      </section>

      {searching ? (
        <section aria-label="Answers" className="learn-fade mx-auto mt-10 max-w-5xl">
          {found === 0 ? (
            <p className="mx-auto max-w-xl rounded-2xl border border-dashed border-foreground/15 px-6 py-8 text-center">
              Nothing matches. Try fewer words, or{" "}
              <Link href="/help/support" className="underline decoration-brand underline-offset-4">
                ask us
              </Link>
              .
            </p>
          ) : null}
          {results.tasks.length ? (
            <div>
              <h2 className={heading}>Tasks</h2>
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {results.tasks.map((t) => (
                  <li key={t.title}>
                    <TaskCard task={t as TaskTile} compact />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {results.articles.length ? (
              <div>
                <h2 className={heading}>Guides</h2>
                <ul className="mt-2 grid gap-0.5">
                  {results.articles.map((a) => (
                    <li key={a.slug}>
                      <Link href={`/help/${a.slug}`} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-muted">
                        <BookOpen aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.6} />
                        <span className="min-w-0">
                          <span className="block font-medium">{a.title}</span>
                          <span className="block text-sm text-muted-foreground">{a.summary}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {results.lessons.length ? (
              <div>
                <h2 className={heading}>Picture Lessons</h2>
                <ul className="mt-2 grid gap-0.5">
                  {results.lessons.map((s) => (
                    <li key={s.id}>
                      <Link href={`/learn/${s.module}/${s.slug}`} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-muted">
                        <GraduationCap aria-hidden className="mt-0.5 size-5 shrink-0 text-clay" strokeWidth={1.6} />
                        <span className="min-w-0">
                          <span className="block font-medium">{s.title}</span>
                          <span className="block text-sm text-muted-foreground">{s.caption}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
      ) : (
        <>
          {tasks.length ? (
            <section aria-labelledby={`${id}-tasks`} className="rise mt-14">
              <h2 id={`${id}-tasks`} className="text-2xl">
                Popular Tasks
              </h2>
              <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {tasks.map((t) => (
                  <li key={t.title}>
                    <TaskCard task={t} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {flow.length ? (
            <section aria-labelledby={`${id}-flow`} className="rise mt-14">
              <h2 id={`${id}-flow`} className="text-2xl">
                How a Project Flows
              </h2>
              <ol className="-mx-5 mt-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0">
                {flow.map((f, i) => (
                  <li key={f.label} className="w-36 shrink-0 snap-start lg:w-auto lg:min-w-0 lg:flex-1 lg:basis-0">
                    <Link href={`/help/${f.article}`} className="group block rounded-xl p-1.5 transition-colors hover:bg-card">
                      <Shot shot={f.shot ?? undefined} alt="" icon="compass" markers={false} zoom priority className="rounded-md shadow-none" />
                      <span className="mt-2 flex items-baseline gap-1.5 px-0.5 text-sm">
                        <span className="text-xs text-muted-foreground">{i + 1}</span>
                        <span className="font-medium">{f.label}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {role ? (
            <section aria-label="Learn" className="rise mt-14">
              <Link href="/learn" className="card-link group flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-card px-6 py-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-8">
                <span className="flex items-center gap-5">
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-muted">
                    <GraduationCap aria-hidden className="size-7 text-clay" strokeWidth={1.4} />
                  </span>
                  <span>
                    <span className="block font-heading text-2xl">Learn With a Practice Project</span>
                    <span className="mt-1 block text-muted-foreground">Short picture lessons, then try it yourself where nothing is real.</span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 font-medium">
                  Open Learn
                  <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </section>
          ) : null}

          <section aria-labelledby={`${id}-all`} className="rise mt-14">
            <h2 id={`${id}-all`} className="text-2xl">
              All Guides
            </h2>
            <div className="mt-5 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((c) => (
                <div key={c}>
                  <h3 className={heading}>{c}</h3>
                  <ul className="mt-2 grid gap-0.5">
                    {articles
                      .filter((a) => a.category === c)
                      .map((a) => (
                        <li key={a.slug}>
                          <Link href={`/help/${a.slug}`} className="-mx-2 block rounded-md px-2 py-1.5 text-[15px] hover:bg-card hover:text-foreground">
                            {a.title}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <div className="mt-14 flex justify-center">
        <Link href="/help/support" className="inline-flex h-11 items-center gap-2 rounded-md px-5 text-sm font-medium text-muted-foreground ring-1 ring-foreground/12 transition-colors hover:bg-card hover:text-foreground">
          <LifeBuoy aria-hidden className="size-4" strokeWidth={1.7} />
          Contact Support
        </Link>
      </div>
    </div>
  );
}
