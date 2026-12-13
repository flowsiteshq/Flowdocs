import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deliverSignatureRequests, SIGNATURE_EMAIL_DEADLINE_MS } from "./email";

const recipients = (count = 3) => Array.from({ length: count }, (_, i) => ({
  name: `Signer ${i + 1}`, email: `signer${i + 1}@example.test`, signingToken: `private-token-${i + 1}`,
  status: "pending", signingOrder: i + 1,
}));
const document = { title: "Test agreement", message: "Please review", signingMode: "parallel" };
const fetchMock = vi.fn();
const accepted = (count: number) => ({ ok: true, json: async () => ({ data: Array.from({ length: count }, (_, i) => ({ id: `email-${i}` })) }) } as Response);

describe("bounded private signature email batches", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "synthetic-key");
    vi.stubEnv("FLOWDOCS_FROM_EMAIL", "FlowDocs <noreply@example.test>");
    vi.stubEnv("FLOWDOCS_PUBLIC_URL", "https://documents.example.test");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("dispatches parallel signers in one request without sharing other recipients or links", async () => {
    fetchMock.mockResolvedValue(accepted(3));
    expect(await deliverSignatureRequests(document, recipients())).toEqual({ mode: "email", sent: 3, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.resend.com/emails/batch");
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(payload).toHaveLength(3);
    payload.forEach((message: { to: string[]; text: string }, index: number) => {
      expect(message.to).toEqual([`signer${index + 1}@example.test`]);
      expect(message.text).toContain(`/sign/private-token-${index + 1}`);
      expect(message.text.match(/private-token-/g)).toHaveLength(1);
    });
  });

  it("preserves sequential signing and excludes completed or declined recipients", async () => {
    const people = recipients(); people[0].status = "signed";
    fetchMock.mockResolvedValue(accepted(1));
    expect(await deliverSignatureRequests({ ...document, signingMode: "sequential" }, people)).toMatchObject({ sent: 1, failed: 0 });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).map((m: { to: string[] }) => m.to)).toEqual([["signer2@example.test"]]);
    people[1].status = "declined";
    expect(await deliverSignatureRequests({ ...document, signingMode: "sequential" }, people)).toMatchObject({ sent: 0, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reuses initial request keys and separates explicit reminders", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-13T21:00:00Z"));
    fetchMock.mockResolvedValue(accepted(3));
    await deliverSignatureRequests(document, recipients());
    await deliverSignatureRequests(document, recipients());
    await deliverSignatureRequests(document, recipients(), true);
    await deliverSignatureRequests(document, recipients(), true);
    const keys = fetchMock.mock.calls.map(call => call[1].headers["Idempotency-Key"]);
    expect(keys[0]).toBe(keys[1]); expect(keys[2]).toBe(keys[3]); expect(keys[2]).not.toBe(keys[0]);
    expect(keys[0]).not.toContain("private-token");
  });

  it("uses batches of at most 100 and accounts for partial provider acceptance", async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(accepted(100)).mockResolvedValueOnce(accepted(1));
    const pending = deliverSignatureRequests(document, recipients(102));
    await vi.advanceTimersByTimeAsync(551);
    expect(await pending).toEqual({ mode: "email", sent: 101, failed: 1 });
    expect(fetchMock.mock.calls.map(call => JSON.parse(call[1].body).length)).toEqual([100, 2]);
  });

  it.each(["fetch", "body"])("bounds a stalled %s for all signers, without a serial ten-second wait per person", async stage => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(() => stage === "fetch" ? new Promise(() => undefined) : Promise.resolve({ ok: true, json: () => new Promise(() => undefined) }));
    const pending = deliverSignatureRequests(document, recipients(105));
    await vi.advanceTimersByTimeAsync(SIGNATURE_EMAIL_DEADLINE_MS + 1);
    expect(await pending).toEqual({ mode: "email", sent: 0, failed: 105 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it("reports provider rejection and malformed responses as failures without claiming delivery", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true, json: async () => ({ data: "invalid" }) });
    expect(await deliverSignatureRequests(document, recipients())).toMatchObject({ sent: 0, failed: 3 });
    expect(await deliverSignatureRequests(document, recipients())).toMatchObject({ sent: 0, failed: 3 });
  });

  it("does not overcount duplicate provider message IDs", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ data: [{ id: "duplicate" }, { id: "duplicate" }, {}] }) });
    expect(await deliverSignatureRequests(document, recipients())).toMatchObject({ sent: 1, failed: 2 });
  });

  it("keeps manual sharing available when email or public URL configuration is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await deliverSignatureRequests(document, recipients())).toEqual({ mode: "manual", sent: 0, failed: 0 });
    vi.stubEnv("RESEND_API_KEY", "synthetic-key"); vi.stubEnv("FLOWDOCS_PUBLIC_URL", "not a URL");
    expect(await deliverSignatureRequests(document, recipients())).toEqual({ mode: "manual", sent: 0, failed: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
