import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { clients, projectMembers, projects, users } from "@/lib/db/schema";
import { normaliseMobile } from "@/lib/sms";
import { contactMessaging, type ContactMessaging } from "./preferences";

// The addresses and mobiles a studio uses to reach one client: the client's own, and those of everyone invited to
// the portal for the client's projects. Used to show consent and choices on the client page, and to check that an
// action there is about one of this client's own addresses.

export type ClientAddress = { channel: "email" | "sms"; address: string; who: string; addedAt: Date; messaging: ContactMessaging };

export async function clientAddresses(studioId: string, clientId: string): Promise<ClientAddress[]> {
  const [client] = await db.select().from(clients).where(and(eq(clients.studioId, studioId), eq(clients.id, clientId))).limit(1);
  if (!client) return [];
  const projectIds = (await db.select({ id: projects.id }).from(projects).where(and(eq(projects.studioId, studioId), eq(projects.clientId, clientId)))).map((p) => p.id);
  const members = projectIds.length
    ? await db
        .select({ name: users.name, email: users.email, phone: projectMembers.phone, createdAt: projectMembers.createdAt })
        .from(projectMembers)
        .innerJoin(users, eq(projectMembers.userId, users.id))
        .where(and(eq(projectMembers.studioId, studioId), inArray(projectMembers.projectId, projectIds)))
    : [];
  const found = new Map<string, Omit<ClientAddress, "messaging">>();
  const add = (channel: "email" | "sms", address: string | null | undefined, who: string, addedAt: Date) => {
    const clean = channel === "email" ? address?.trim().toLowerCase() : normaliseMobile(address);
    if (clean && !found.has(`${channel}:${clean}`)) found.set(`${channel}:${clean}`, { channel, address: clean, who, addedAt });
  };
  add("email", client.email, client.name, client.createdAt);
  add("sms", client.phone, client.name, client.createdAt);
  for (const m of members) {
    add("email", m.email, m.name, m.createdAt);
    add("sms", m.phone, m.name, m.createdAt);
  }
  return Promise.all([...found.values()].map(async (a) => ({ ...a, messaging: await contactMessaging(studioId, a.channel === "email" ? { email: a.address } : { mobile: a.address }) })));
}
