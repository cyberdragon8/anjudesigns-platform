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


const contact = (c: ClientRow) => [c.email, formatAuPhone(c.phone)].filter(Boolean).join(", ");
// Phone numbers match as stored, as shown, and with or without their spaces.
const texts = (c: ClientRow) => [c.name, c.email ?? "", c.phone ?? "", formatAuPhone(c.phone), formatAuPhone(c.phone).replace(/\s+/g, "")];

/** The studio's clients as a tidy table, with a search by name, email or phone above it. */
export function ClientList({ rows }: { rows: ClientRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const q = query.trim();
  const shown = q ? rows.filter((c) => texts(c).some((t) => matchScore(t, q) > 0)) : rows;

  return (
    <>
      {rows.length ? (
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
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Clients, by name</caption>
            <thead className="text-xs text-muted-foreground max-sm:sr-only">
              <tr className="border-b border-border/70">
                <th scope="col" className="px-6 py-3 font-medium sm:px-8">
                  Client
                </th>
                <th scope="col" className="px-3 py-3 font-medium max-md:sr-only">
                  Contact
                </th>
                <th scope="col" className="px-3 py-3 text-right font-medium">
                  Projects
                </th>
                <th scope="col" className="w-12 pr-6 sm:pr-8">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {shown.map((client) => (
                <tr key={client.id} className="group relative transition-colors hover:bg-background/60">
                  <th scope="row" className="px-6 py-3.5 font-normal sm:px-8">
                    <span className="flex items-center gap-3">
                      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[13px] font-medium text-brand">
                        {initials(client.name)}
                      </span>
                      <span className="min-w-0">
                        {/* The name's link covers the whole row, so the row is one large target. */}
                        <Link href={`/clients/${client.id}`} className="block font-medium underline-offset-4 after:absolute after:inset-0 group-hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-ring">
                          {client.name}
                        </Link>
                        <span className="block truncate text-xs text-muted-foreground md:hidden">{contact(client) || "No contact details yet"}</span>
                      </span>
                    </span>
                  </th>
                  <td className="px-3 py-3.5 text-muted-foreground max-md:hidden">{contact(client) || "No contact details yet"}</td>
                  <td className="px-3 py-3.5 text-right whitespace-nowrap text-muted-foreground tabular-nums lining-nums">{client.projectCount === 1 ? "1 project" : `${client.projectCount} projects`}</td>
                  <td className="pr-6 sm:pr-8">
                    <ChevronRight aria-hidden className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
