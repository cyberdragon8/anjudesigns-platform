import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { projects, studioMailSettings, studios } from "@/lib/db/schema";
import { cleanDomain, type AddressBook } from "./address";
import { cleanPrefix, defaultPrefix } from "./codes";
import { firstName } from "./merge";

// A studio's mail settings, project codes and sending identity. Every query takes the studio id.

export type MailSettings = typeof studioMailSettings.$inferSelect;

export async function getMailSettings(studioId: string): Promise<MailSettings> {
  const [row] = await db.select().from(studioMailSettings).where(eq(studioMailSettings.studioId, studioId)).limit(1);
  return row ?? { studioId, codePrefix: null, nextCodeNumber: 1, fromNameStyle: "designer", fromAddress: null, replyDomain: null, aiDrafts: true, voice: null, updatedBy: null, updatedAt: new Date(0) };
}

/** The platform's shared inbound domain, used until a studio sets up its own reply domain. */
export function sharedInboundDomain(): string | null {
  return cleanDomain(process.env.INBOUND_EMAIL_DOMAIN);
}

/** Where this studio's replies arrive: its own reply domain, else the platform's shared one, else nowhere yet. */
export function addressBook(studio: { slug: string }, settings: Pick<MailSettings, "replyDomain">): AddressBook | null {
  if (settings.replyDomain) return { domain: settings.replyDomain, shared: false, slug: studio.slug };
  const shared = sharedInboundDomain();
  return shared ? { domain: shared, shared: true, slug: studio.slug } : null;
}

export function codePrefixFor(settings: Pick<MailSettings, "codePrefix">, studioName: string): string {
  return cleanPrefix(settings.codePrefix) ?? defaultPrefix(studioName);
}

/**
 * Who an email says it is from. "Dana at Harbour Interiors" or the studio's name, from the studio's own verified
 * address when it has one, otherwise from the platform's address with the same name.
 */
export function senderIdentity(settings: Pick<MailSettings, "fromNameStyle" | "fromAddress">, studioName: string, userName: string): { from?: string; fromName: string } {
  const name = (settings.fromNameStyle === "studio" ? studioName : `${firstName(userName) || userName} at ${studioName}`).replace(/[<>"\r\n]/g, "");
  return settings.fromAddress ? { from: `${name} <${settings.fromAddress}>`, fromName: name } : { fromName: name };
}

const isUniqueViolation = (error: unknown) => (error as { code?: string; cause?: { code?: string } })?.code === "23505" || (error as { cause?: { code?: string } })?.cause?.code === "23505";

/**
 * Gives a project its code the first time one is needed, such as AD-0042, and returns it. The studio's counter
 * moves and the project is updated in one statement, so two people sending at once never get the same number.
 * A project that already has a code keeps it.
 */
export async function ensureProjectCode(studioId: string, projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ code: projects.code, studioName: studios.name })
    .from(projects)
    .innerJoin(studios, eq(projects.studioId, studios.id))
    .where(and(eq(projects.studioId, studioId), eq(projects.id, projectId)))
    .limit(1);
  if (!row) return null;
  if (row.code) return row.code;
  const fallback = defaultPrefix(row.studioName);
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const result = await db.execute<{ code: string }>(sql`
        with counter as (
          insert into ${studioMailSettings} (studio_id, next_code_number) values (${studioId}, 2)
          on conflict (studio_id) do update set next_code_number = ${studioMailSettings}.next_code_number + 1
          returning next_code_number - 1 as n, coalesce(code_prefix, ${fallback}) as prefix
        )
        update ${projects} set code = counter.prefix || '-' || case when counter.n < 10000 then lpad(counter.n::text, 4, '0') else counter.n::text end
        from counter
        where ${projects.id} = ${projectId} and ${projects.studioId} = ${studioId} and ${projects.code} is null
        returning ${projects.code} as code`);
      const code = result.rows[0]?.code;
      if (code) return code;
      // Someone else gave it a code a moment ago.
      const [again] = await db.select({ code: projects.code }).from(projects).where(and(eq(projects.studioId, studioId), eq(projects.id, projectId))).limit(1);
      return again?.code ?? null;
    } catch (error) {
      // The number is already taken, for example after the prefix was changed back. Try the next one.
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new Error("Could not give the project a code");
}

/** Gives every project in the studio a code, oldest first. Used once from settings. */
export async function codeEveryProject(studioId: string): Promise<number> {
  const missing = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.studioId, studioId), isNull(projects.code))).orderBy(asc(projects.createdAt)).limit(1000);
  for (const p of missing) await ensureProjectCode(studioId, p.id);
  return missing.length;
}
