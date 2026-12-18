"use client";

import { BookOpen, Camera, CornerDownLeft, FolderKanban, Inbox, Monitor, Moon, Plus, Search, Sofa, Sun, Truck, UserRound, Wand2, type LucideIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { paletteSearch, type PaletteResults } from "@/app/(app)/palette-actions";
import { cn } from "@/lib/utils";

// The command palette: one search box for projects, rooms, clients, suppliers, help and products, plus quick
// actions. Opens with Cmd K or Ctrl K anywhere, with "/" when not typing in a field, or from the Search buttons.

export const OPEN_PALETTE_EVENT = "studioanju:open-palette";
export const openPalette = () => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));

const subscribeNothing = () => () => {};
const isApple = () => /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);

/** The keyboard shortcut, in the reader's own terms. Plain text in a soft key shape, not a code font. */
export function ShortcutHint({ className }: { className?: string }) {
  const apple = useSyncExternalStore(subscribeNothing, isApple, () => false);
  return (
    <kbd aria-hidden className={cn("inline-flex h-6 items-center rounded-md border border-current/20 px-1.5 font-sans text-[11px] font-medium leading-none tracking-wide opacity-70", className)}>
      {apple ? "⌘ K" : "Ctrl K"}
    </kbd>
  );
}

type Entry = {
  id: string;
  group: string;
  label: string;
  detail?: string | null;
  icon?: LucideIcon;
  image?: string | null;
  meta?: string | null;
  href?: string;
  run?: () => void;
};

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
const matches = (label: string, q: string) => {
  const text = label.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.includes(w));
};

export function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ q: string; data: PaletteResults } | null>(null);
  const [active, setActive] = useState(0);
  const ids = { list: useId(), label: useId() };

  const show = useCallback(() => {
    setQ("");
    setResults(null);
    setActive(0);
    setOpen(true);
    // Open straight away as well: the dialog's close event can arrive after a quick reopen and must not win.
    const el = dialog.current;
    if (el && !el.open) {
      el.showModal();
      input.current?.focus();
    }
  }, []);

  // Open and close the native dialog to match, so focus is held inside it and Escape closes it.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (open) requestAnimationFrame(() => input.current?.focus());
    if (!open && el.open) el.close();
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) setOpen(false);
        else show();
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, show);
    };
  }, [show]);

  // Searches a moment after typing stops. Answers to older searches are dropped.
  useEffect(() => {
    if (!open) return;
    const term = q.trim();
    if (term.length < 2) return;
    const id = ++request.current;
    const timer = setTimeout(() => {
      paletteSearch(term)
        .then((data) => {
          if (id === request.current) setResults({ q: term, data });
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [q, open]);

  const projectId = pathname.match(/^\/projects\/([0-9a-f-]{36})/)?.[1] ?? null;
  const term = q.trim();
  const data = term.length >= 2 && results ? results.data : null;
  const searching = term.length >= 2 && results?.q !== term;

  const entries = useMemo(() => {
    const list: Entry[] = [];
    const actions: Entry[] = [
      { id: "new-project", group: "Actions", label: "New Project", icon: Plus, href: "/projects/new" },
      projectId
        ? { id: "new-render", group: "Actions", label: "New Render", detail: "For this project", icon: Camera, href: `/projects/${projectId}/renders` }
        : { id: "new-render", group: "Actions", label: "New Render", detail: "Choose a project first", icon: Camera, href: "/projects" },
      { id: "inbox", group: "Actions", label: "Open Inbox", icon: Inbox, href: "/inbox" },
      ...(theme !== "light" ? [{ id: "theme-light", group: "Actions", label: "Switch to Light Theme", icon: Sun, run: () => setTheme("light") }] : []),
      ...(theme !== "dark" ? [{ id: "theme-dark", group: "Actions", label: "Switch to Dark Theme", icon: Moon, run: () => setTheme("dark") }] : []),
      ...(theme !== "system" ? [{ id: "theme-system", group: "Actions", label: "Use the Device Theme", icon: Monitor, run: () => setTheme("system") }] : []),
    ];
    list.push(...actions.filter((a) => !term || matches(`${a.label} ${a.detail ?? ""}`, term)));
    if (!data) return list;

    for (const r of data.rooms.slice(0, 3)) list.push({ id: `schemes-${r.id}`, group: "Actions", label: `Propose Schemes for ${r.name}`, detail: r.projectName, icon: Wand2, href: `/projects/${r.projectId}/rooms/${r.id}/schemes` });
    for (const p of data.projects.slice(0, 3)) list.push({ id: `selections-${p.id}`, group: "Actions", label: `Open Selections for ${p.name}`, icon: Sofa, href: `/projects/${p.id}/schedule` });
    if (!projectId) for (const p of data.projects.slice(0, 2)) list.push({ id: `render-${p.id}`, group: "Actions", label: `New Render for ${p.name}`, icon: Camera, href: `/projects/${p.id}/renders` });

    for (const p of data.projects) list.push({ id: `project-${p.id}`, group: "Projects", label: p.name, detail: p.detail, icon: FolderKanban, href: `/projects/${p.id}` });
    for (const r of data.rooms) list.push({ id: `room-${r.id}`, group: "Rooms", label: r.name, detail: r.projectName, icon: Sofa, href: `/projects/${r.projectId}/schedule` });
    for (const p of data.products) list.push({ id: `product-${p.id}`, group: "Products", label: p.name, detail: p.detail, image: p.image, meta: p.price, href: `/catalogue/${p.id}` });
    for (const c of data.clients) list.push({ id: `client-${c.id}`, group: "Clients", label: c.name, icon: UserRound, href: `/clients/${c.id}` });
    for (const s of data.suppliers) list.push({ id: `supplier-${s.id}`, group: "Suppliers", label: s.name, icon: Truck, href: `/suppliers/${s.id}` });
    for (const h of data.help) list.push({ id: `help-${h.slug}`, group: "Help", label: h.title, detail: h.summary, icon: BookOpen, href: `/help/${h.slug}` });
    return list;
  }, [data, projectId, setTheme, term, theme]);

  const current = Math.min(active, Math.max(0, entries.length - 1));
  const optionId = (i: number) => `${ids.list}-${i}`;

  const choose = (entry: Entry | undefined) => {
    if (!entry) return;
    setOpen(false);
    if (entry.run) entry.run();
    else if (entry.href) router.push(entry.href);
  };

  // Keep the highlighted option in view while moving with the arrow keys.
  const listId = ids.list;
  useEffect(() => {
    if (open) document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, open, listId]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(entries.length ? (current + 1) % entries.length : 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(entries.length ? (current - 1 + entries.length) % entries.length : 0);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(Math.max(0, entries.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(entries[current]);
    }
  };

  const groups = [...new Set(entries.map((e) => e.group))];
  const noMatches = term.length >= 2 && !searching && data && entries.length === 0;

  return (
    <dialog
      ref={dialog}
      aria-label="Search"
      onClose={() => {
        if (!dialog.current?.open) setOpen(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      className="m-0 mx-auto mt-[max(1rem,8vh)] h-auto max-h-[min(42rem,84dvh)] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-[1.5rem] bg-card p-0 text-foreground shadow-2xl ring-1 ring-foreground/10 backdrop:bg-foreground/35 backdrop:backdrop-blur-[2px] open:flex open:flex-col"
    >
      {open ? (
        <>
          <div className="flex items-center gap-3 border-b border-border px-5">
            <Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            <label id={ids.label} className="sr-only">
              Search projects, rooms, clients, products and help
            </label>
            <input
              ref={input}
              role="combobox"
              aria-expanded="true"
              aria-controls={ids.list}
              aria-labelledby={ids.label}
              aria-autocomplete="list"
              aria-activedescendant={entries.length ? optionId(current) : undefined}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={100}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Search or type a command"
              className="h-16 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground"
            />
            <button type="button" onClick={() => setOpen(false)} className="inline-flex h-10 items-center rounded-full px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:h-11">
              Close
            </button>
          </div>

          <p role="status" aria-live="polite" className="sr-only">
            {searching ? "Searching" : data ? `${entries.length} ${entries.length === 1 ? "result" : "results"}` : ""}
          </p>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-2.5">
            <div id={ids.list} role="listbox" aria-labelledby={ids.label} className="grid gap-1">
              {groups.map((group, g) => (
                <div key={group} role="presentation">
                  <div id={`${ids.list}-g${g}`} aria-hidden className="px-3 pb-1 pt-3 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    {group}
                  </div>
                  <div role="group" aria-labelledby={`${ids.list}-g${g}`} className="grid gap-0.5">
                    {entries.map((entry, i) =>
                      entry.group !== group ? null : (
                        <div
                          key={entry.id}
                          id={optionId(i)}
                          role="option"
                          aria-selected={i === current}
                          onMouseMove={() => i !== current && setActive(i)}
                          onClick={() => choose(entry)}
                          className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition-colors", i === current ? "bg-muted" : "hover:bg-muted/60")}
                        >
                          {entry.group === "Products" ? (
                            entry.image ? (
                              // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
                              <img src={entry.image} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-11 shrink-0 rounded-lg bg-white object-contain p-1 ring-1 ring-foreground/[0.06]" />
                            ) : (
                              <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted">
                                <Sofa className="size-4 text-muted-foreground" />
                              </span>
                            )
                          ) : entry.icon ? (
                            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background ring-1 ring-foreground/[0.06]">
                              <entry.icon className="size-[18px] text-muted-foreground" strokeWidth={1.7} />
                            </span>
                          ) : null}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{entry.label}</span>
                            {entry.detail ? <span className="block truncate text-sm text-muted-foreground">{entry.detail}</span> : null}
                          </span>
                          {entry.meta ? <span className="shrink-0 text-sm text-muted-foreground">{entry.meta}</span> : null}
                          {i === current ? <CornerDownLeft aria-hidden className="size-4 shrink-0 text-muted-foreground max-sm:hidden" /> : null}
                        </div>
                      ),
                    )}
                  </div>
                </div>
              ))}
            </div>
            {noMatches ? <p className="px-3 py-6 text-center text-muted-foreground">Nothing found. Try fewer words.</p> : null}
            {term.length < 2 ? <p className="px-3 pb-2 pt-4 text-sm text-muted-foreground">Type to search projects, rooms, clients, suppliers, products and help. Products can be described, like oak armchair under 2k.</p> : null}
            {searching && !data ? <p className="px-3 pb-2 pt-4 text-sm text-muted-foreground">Searching</p> : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border px-5 py-3 text-xs text-muted-foreground max-sm:hidden">
            <span>Up and down arrows to move</span>
            <span>Enter to open</span>
            <span>Esc to close</span>
          </div>
        </>
      ) : null}
    </dialog>
  );
}

/** The Search button at the top of the side menu. Folds to an icon with the menu. */
export function SidebarSearchButton({ collapsed }: { collapsed: boolean }) {
  return (
    <button
      type="button"
      onClick={openPalette}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K"
      aria-label={collapsed ? "Search" : undefined}
      title={collapsed ? "Search" : undefined}
      className={cn(
        "flex items-center rounded-xl text-[14px] text-sidebar-foreground/70 ring-1 ring-white/[0.08] transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
        collapsed ? "mx-auto size-11 justify-center" : "h-10 w-full gap-3 px-2.5 pointer-coarse:h-11",
      )}
    >
      <Search aria-hidden className="size-[18px] shrink-0 text-sidebar-foreground/50" strokeWidth={1.6} />
      {collapsed ? null : (
        <>
          <span className="flex-1 text-left">Search</span>
          <ShortcutHint />
        </>
      )}
    </button>
  );
}

/** The search icon in the phone and tablet top bar. */
export function TopBarSearchButton() {
  return (
    <button type="button" onClick={openPalette} aria-haspopup="dialog" aria-label="Search" className="inline-flex size-11 items-center justify-center rounded-full">
      <Search aria-hidden className="size-5" />
    </button>
  );
}
