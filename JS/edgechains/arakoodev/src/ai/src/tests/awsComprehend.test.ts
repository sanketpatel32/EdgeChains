import { describe, test, expect, vi } from "vitest";
import { AwsComprehend } from "../lib/aws-comprehend/comprehend";

function fakeClient(entities: any[]) {
  return {
    send: vi.fn().mockResolvedValue({ Entities: entities }),
  };
}

describe("AwsComprehend", () => {
  test("detectPii returns entities from the client", async () => {
    const entities = [
      { Type: "NAME", BeginOffset: 0, EndOffset: 4, Score: 0.99 },
    ];
    const client = fakeClient(entities);
    const comprehend = new AwsComprehend({ client });
    const res = await comprehend.detectPii("John lives in Paris");
    expect(res).toEqual(entities);
    expect(client.send).toHaveBeenCalledTimes(1);
  });

  test("redact replaces entities with their type placeholder", async () => {
    const client = fakeClient([
      { Type: "NAME", BeginOffset: 0, EndOffset: 4 },
      { Type: "LOCATION", BeginOffset: 16, EndOffset: 21 },
    ]);
    const comprehend = new AwsComprehend({ client });
    const out = await comprehend.redact("John travels to Paris today");
    expect(out).toBe("[NAME] travels to [LOCATION] today");
  });

  test("redact supports a fixed placeholder string", async () => {
    const client = fakeClient([{ Type: "NAME", BeginOffset: 0, EndOffset: 4 }]);
    const comprehend = new AwsComprehend({ client });
    const out = await comprehend.redact("John is here", {
      placeholder: "[REDACTED]",
    });
    expect(out).toBe("[REDACTED] is here");
  });

  test("redact supports a placeholder function", async () => {
    const client = fakeClient([
      { Type: "EMAIL", BeginOffset: 8, EndOffset: 15 },
    ]);
    const comprehend = new AwsComprehend({ client });
    const out = await comprehend.redact("Contact a@b.com now", {
      placeholder: (e) => `<${e.Type}>`,
    });
    expect(out).toBe("Contact <EMAIL> now");
  });

  test("redact filters by entity types when requested", async () => {
    const client = fakeClient([
      { Type: "NAME", BeginOffset: 0, EndOffset: 4 },
      { Type: "DATE_TIME", BeginOffset: 10, EndOffset: 20 },
    ]);
    const comprehend = new AwsComprehend({ client });
    const out = await comprehend.redact("John born 01/01/1990", {
      entityTypes: ["NAME"] as any,
    });
    expect(out).toBe("[NAME] born 01/01/1990");
  });

  test("redact chains with promise inputs", async () => {
    const client = fakeClient([{ Type: "NAME", BeginOffset: 3, EndOffset: 7 }]);
    const comprehend = new AwsComprehend({ client });
    const upstream = Promise.resolve("Hi John!");
    const out = await comprehend.redact(upstream);
    expect(out).toBe("Hi [NAME]!");
  });

  test("redact returns input unchanged when it is empty", async () => {
    const client = fakeClient([]);
    const comprehend = new AwsComprehend({ client });
    expect(await comprehend.redact("")).toBe("");
    expect(client.send).not.toHaveBeenCalled();
  });

  test("redact handles multiple adjacent entities via static applyRedactions", () => {
    const out = AwsComprehend.applyRedactions(
      "a@b.com 555-1234",
      [
        { Type: "EMAIL", BeginOffset: 0, EndOffset: 7 },
        { Type: "PHONE", BeginOffset: 8, EndOffset: 16 },
      ],
      "type",
    );
    expect(out).toBe("[EMAIL] [PHONE]");
  });
});
