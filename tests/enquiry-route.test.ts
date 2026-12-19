import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signEnquiry } from "@/lib/leads/enquiry";

// The route with the database, the limiter and the emails swapped for stand-ins, so every answer it can
// give is checked without a server. Everyone here is made up.

const mocks = vi.hoisted(() => ({
  allowRequest: vi.fn<(...args: unknown[]) => Promise<boolean>>(async () => true),
  enquiryStudio: vi.fn(async (): Promise<{ id: string; name: string; slug: string } | null> => ({ id: "0b8f6c1e-2d3a-4b5c-8d7e-9f0a1b2c3d4e", name: "Sample Studio", slug: "sample-studio" })),
  saveEnquiry: vi.fn<(...args: unknown[]) => Promise<{ created: boolean; leadId: string }>>(async () => ({ created: true, leadId: "lead-1" })),
  notifyEnquiry: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (task: () => unknown) => void task() }));
vi.mock("@/lib/security/rate-limit", () => ({ allowRequest: mocks.allowRequest, clientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/leads/enquiry-intake", () => ({ enquiryStudio: mocks.enquiryStudio, saveEnquiry: mocks.saveEnquiry, notifyEnquiry: mocks.notifyEnquiry }));

import { POST } from "@/app/api/public/enquiry/route";

const secret = "route-test-enquiry-secret-0123456789";
const enquiry = { enquiryId: "3f1c2a9e-5b7d-4c1a-9e2f-0a1b2c3d4e5f", fullName: "Rowan Example", email: "Rowan@Example.com", mobile: "0412 345 678", message: "Hello there.", consent: true };

function send(body: string, over: { headers?: Record<string, string>; secret?: string; at?: number } = {}) {
  const timestamp = String(Math.floor((over.at ?? Date.now()) / 1000));
  const headers = { "content-type": "application/json", "x-enquiry-timestamp": timestamp, "x-enquiry-signature": signEnquiry(over.secret ?? secret, timestamp, body), ...over.headers };
  return POST(new Request("https://app.example.test/api/public/enquiry", { method: "POST", body, headers }));
}

beforeEach(() => {
  vi.stubEnv("ENQUIRY_SECRET", secret);
  vi.stubEnv("BETTER_AUTH_URL", "https://app.example.test/");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  mocks.allowRequest.mockImplementation(async () => true);
  mocks.saveEnquiry.mockImplementation(async () => ({ created: true, leadId: "lead-1" }));
  mocks.enquiryStudio.mockImplementation(async () => ({ id: "0b8f6c1e-2d3a-4b5c-8d7e-9f0a1b2c3d4e", name: "Sample Studio", slug: "sample-studio" }));
});

describe("POST /api/public/enquiry", () => {
  it("does not exist until the secret is set", async () => {
    vi.stubEnv("ENQUIRY_SECRET", "");
    const response = await send(JSON.stringify(enquiry));
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
    expect(mocks.allowRequest).not.toHaveBeenCalled();
    expect(mocks.saveEnquiry).not.toHaveBeenCalled();
  });

  it("makes the lead, then sends the emails, and answers 201", async () => {
    const response = await send(JSON.stringify(enquiry));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(mocks.saveEnquiry).toHaveBeenCalledTimes(1);
    const [studio, saved] = mocks.saveEnquiry.mock.calls[0] as [{ slug: string }, Record<string, unknown>];
    expect(studio.slug).toBe("sample-studio");
    expect(saved).toMatchObject({ email: "rowan@example.com", mobile: "+61412345678", projectType: "not_sure" });
    expect(mocks.notifyEnquiry).toHaveBeenCalledTimes(1);
    expect(mocks.notifyEnquiry.mock.calls[0][0]).toMatchObject({ leadId: "lead-1", origin: "https://app.example.test" });
  });

  it("answers 200 for a repeat and sends nothing", async () => {
    mocks.saveEnquiry.mockImplementation(async () => ({ created: false, leadId: "lead-1" }));
    const response = await send(JSON.stringify(enquiry));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.notifyEnquiry).not.toHaveBeenCalled();
  });

  it("refuses a missing, wrong or stale signature before looking anything up", async () => {
    const body = JSON.stringify(enquiry);
    const answers = [
      await send(body, { secret: "another-secret-entirely-0123456789" }),
      await send(body, { at: Date.now() - 6 * 60 * 1000 }),
      await send(body, { headers: { "x-enquiry-signature": "" } }),
      await send(body, { headers: { "x-enquiry-timestamp": "" } }),
      await send(`${body} `, { headers: { "x-enquiry-signature": signEnquiry(secret, String(Math.floor(Date.now() / 1000)), body) } }),
    ];
    for (const response of answers) {
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ ok: false, error: "The signature is missing, wrong or out of date." });
    }
    expect(mocks.enquiryStudio).not.toHaveBeenCalled();
    expect(mocks.saveEnquiry).not.toHaveBeenCalled();
  });

  it("reads JSON only, up to 32 KB", async () => {
    const body = JSON.stringify(enquiry);
    expect((await send(body, { headers: { "content-type": "text/plain" } })).status).toBe(415);
    const huge = JSON.stringify({ ...enquiry, message: "a".repeat(33 * 1024) });
    expect((await send(huge)).status).toBe(413);
    expect((await send("{not json")).status).toBe(400);
    expect(mocks.saveEnquiry).not.toHaveBeenCalled();
  });

  it("answers 422 with a message for each field, and nothing else", async () => {
    const response = await send(JSON.stringify({ ...enquiry, mobile: "07 3000 0000", email: "nope", consent: false }));
    expect(response.status).toBe(422);
    const answer = await response.json();
    expect(Object.keys(answer).sort()).toEqual(["fieldErrors", "ok"]);
    expect(answer.ok).toBe(false);
    expect(Object.keys(answer.fieldErrors).sort()).toEqual(["consent", "email", "mobile"]);
    expect(mocks.saveEnquiry).not.toHaveBeenCalled();
  });

  it("answers 404 when it is not clear which studio the enquiry is for", async () => {
    mocks.enquiryStudio.mockImplementation(async () => null);
    expect((await send(JSON.stringify(enquiry))).status).toBe(404);
    expect(mocks.saveEnquiry).not.toHaveBeenCalled();
  });

  it("limits requests per address, and signed requests per studio", async () => {
    mocks.allowRequest.mockImplementation(async (key: unknown) => !String(key).startsWith("enquiry:ip:"));
    const perAddress = await send(JSON.stringify(enquiry));
    expect(perAddress.status).toBe(429);
    expect(perAddress.headers.get("retry-after")).toBe("60");
    expect(mocks.allowRequest).toHaveBeenCalledWith("enquiry:ip:203.0.113.7", 30, 60);

    mocks.allowRequest.mockImplementation(async (key: unknown) => !String(key).startsWith("enquiry:studio:"));
    expect((await send(JSON.stringify(enquiry))).status).toBe(429);
    expect(mocks.saveEnquiry).not.toHaveBeenCalled();
  });

  it("never passes on what went wrong inside", async () => {
    mocks.saveEnquiry.mockImplementation(async () => {
      throw new Error("connection to db-host-1 refused");
    });
    const response = await send(JSON.stringify(enquiry));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("db-host-1");
    expect(mocks.notifyEnquiry).not.toHaveBeenCalled();
  });
});
