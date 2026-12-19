"use client";

import { ChevronRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Autocomplete } from "@/components/ui/autocomplete";
import { EmptyState, Panel } from "@/components/ui/panel";
import { matchScore, rankSuggestions } from "@/lib/search/suggest";
import { formatAuPhone } from "@/lib/validation/common";

export type ClientRow = { id: string; name: string; email: string | null; phone: string | null; projectCount: number };

// A search box shows once the list is long enough to need one.
const SEARCH_FROM = 8;

const contact = (c: ClientRow) => [c.email, formatAuPhone(c.phone)].filter(Boolean).join(", ");
// Phone numbers match as stored, as shown, and with or without their spaces.
const texts = (c: ClientRow) => [c.name, c.email ?? "", c.phone ?? "", formatAuPhone(c.phone), formatAuPhone(c.phone).replace(/\s+/g, "")];

/** The studio's clients, with a search by name, email or phone when there are many. */
export function ClientList({ rows }: { rows: ClientRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const q = query.trim();
  const shown = q ? rows.filter((c) => texts(c).some((t) => matchScore(t, q) > 0)) : rows;

  return (
    <>
      {rows.length >= SEARCH_FROM ? (
        <div className="rise mb-5 flex flex-wrap items-center justify-between gap-3">
          <Autocomplete
            aria-label="Find a client"
            type="search"
            value={query}
            onValueChange={setQuery}
            onPick={(s) => router.push(`/clients/${s.id}`)}
            suggestions={(text) => rankSuggestions(rows, text, texts, 6).map((c) => ({ id: c.id, label: c.name, detail: contact(c) || undefined }))}
            listLabel="Client names"
            placeholder="Find a client by name, email or phone"
            wrapperClassName="w-full max-w-md"
            className="h-11 bg-card pl-10 pr-10 text-sm [&::-webkit-search-cancel-button]:hidden"
          >
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-[22px] size-4 -translate-y-1/2 text-muted-foreground" />
            {query ? (
              <button type="button" aria-label="Clear the search" onClick={() => setQuery("")} className="absolute right-1 top-[22px] flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted">
                <X aria-hidden className="size-4" />
              </button>
            ) : null}
          </Autocomplete>
          {q ? <p className="text-sm text-muted-foreground">{shown.length === 1 ? "1 client matches" : `${shown.length} clients match`}</p> : null}
        </div>
      ) : null}
      {shown.length === 0 ? (
        <EmptyState title="No Clients Match">Try part of a name, an email or a phone number.</EmptyState>
      ) : (
        <Panel flush className="rise overflow-hidden" bodyClassName="border-t-0">
          <ul className="divide-y divide-border/70">
            {shown.map((client) => (
              <li key={client.id}>
                <Link href={`/clients/${client.id}`} className="group flex items-center gap-4 px-6 py-4 transition-colors hover:bg-background/60 sm:px-8 sm:py-5">
                  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand/10 font-heading text-lg text-brand">
                    {initials(client.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-xl leading-tight group-hover:underline group-hover:underline-offset-4">{client.name}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">{contact(client) || "No contact details yet"}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">{client.projectCount === 1 ? "1 project" : `${client.projectCount} projects`}</span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    // "and" and "&" join two names, as in a couple, so they are not initials.
    .filter((part) => part && !["and", "&"].includes(part.toLowerCase()))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
