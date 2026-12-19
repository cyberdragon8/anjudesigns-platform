import type { Metadata } from "next";
import { SettingsCard } from "@/components/settings/kit";
import { SettingsGrid, SettingsHeader, SettingsPage } from "@/components/settings/page-parts";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { indexSummary } from "@/lib/knowledge/indexer";
import { SOURCE_TYPES, sourceTypeLabels } from "@/lib/knowledge/types";
import { RebuildButton } from "./rebuild-button";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Assistant" };

// What the assistant can search, and the button that rebuilds its index. Studio admins only.
export default async function AssistantSettingsPage() {
  const ctx = await requirePermission("studio.manage_team");
  const summary = await indexSummary(ctx.studio.id).catch(() => null);
  const rows = SOURCE_TYPES.map((type) => ({ type, ...(summary?.find((s) => s.sourceType === type) ?? { records: 0, chunks: 0, updatedAt: null }) })).filter((r) => r.records > 0);
  const latest = summary?.reduce<Date | null>((d, s) => (s.updatedAt && (!d || s.updatedAt > d) ? s.updatedAt : d), null) ?? null;

  return (
    <SettingsPage>
      <SettingsHeader title="Assistant" intro="What the assistant in Search (Cmd K or Ctrl K) can answer from." route="/settings/assistant" />

      <SettingsGrid>
        <SettingsCard
          title="Search Index"
          line="Your studio's records the assistant can search."
          status={summary === null ? { tone: "attention", text: "Not Set Up" } : rows.length ? { tone: "good", text: "Ready" } : { tone: "waiting", text: "Empty" }}
          explain={
            <p>Records are added as they are saved, and everything is checked again each night. Each person only gets answers from records their role can see: trade cost and margin for those who may see costs, invoices and bills for those who manage accounting.</p>
          }
        >
          {summary === null ? (
            <p className="text-sm text-muted-foreground">The index is not set up yet.</p>
          ) : rows.length ? (
            <table className="w-full text-sm">
              <caption className="sr-only">What the assistant can search</caption>
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th scope="col" className="py-2 font-medium">
                    Kind
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Records
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Passages
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.type} className="border-b border-border/60">
                    <td className="py-2">{sourceTypeLabels[r.type]}</td>
                    <td className="py-2 text-right tabular-nums">{r.records.toLocaleString("en-AU")}</td>
                    <td className="py-2 text-right tabular-nums">{r.chunks.toLocaleString("en-AU")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing is indexed yet. Rebuild the index to add your studio&apos;s records.</p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
            <p className="text-sm text-muted-foreground">{latest ? `Last updated ${formatDateTime(latest)}.` : "Not built yet."}</p>
            <RebuildButton />
          </div>
        </SettingsCard>
      </SettingsGrid>
    </SettingsPage>
  );
}
