import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockExecute, mockInitializeDatabase } = vi.hoisted(() => ({
  mockExecute: vi.fn(),
  mockInitializeDatabase: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  pool: {
    execute: mockExecute,
    query: vi.fn(),
  },
}));

vi.mock("@/lib/init-db", () => ({
  initializeDatabase: mockInitializeDatabase,
}));

import { POST } from "./route";

function makeJsonPost(body: unknown) {
  return new Request("http://localhost:3000/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeRawPost(rawBody: string) {
  return new Request("http://localhost:3000/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawBody,
  });
}

describe("POST /api/requests validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInitializeDatabase.mockResolvedValue({ seeded: false });
    mockExecute.mockResolvedValue([{}]);
  });

  it("accepts a valid request and returns HTTP 201", async () => {
    const res = await POST(
      makeJsonPost({
        title: "Fix payment API",
        priority: 1,
        skill: "api",
        effortPoints: 3,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(201);
    expect(data.title).toBe("Fix payment API");
    expect(data.priority).toBe(1);
    expect(data.skill).toBe("api");
    expect(data.effortPoints).toBe(3);
    expect(data.assignedAgentId).toBeNull();
    expect(data.unassignedReason).toBeNull();
    expect(typeof data.id).toBe("string");
    expect(data.createdAt.endsWith("Z")).toBe(true);
    expect(mockExecute).toHaveBeenCalledTimes(1);
  });

  it("rejects a missing title with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({ priority: 1, skill: "api", effortPoints: 2 })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects a title shorter than 3 characters with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({ title: "ab", priority: 1, skill: "api", effortPoints: 2 })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects a title longer than 120 characters with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({
        title: "a".repeat(121),
        priority: 1,
        skill: "api",
        effortPoints: 2,
      })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects an invalid priority with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({
        title: "Valid title",
        priority: 4,
        skill: "api",
        effortPoints: 2,
      })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects an invalid skill with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({
        title: "Valid title",
        priority: 2,
        skill: "devops",
        effortPoints: 2,
      })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects invalid effortPoints with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({
        title: "Valid title",
        priority: 2,
        skill: "ui",
        effortPoints: 6,
      })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects a non-integer priority with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({
        title: "Valid title",
        priority: 1.5,
        skill: "api",
        effortPoints: 2,
      })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects non-integer effortPoints with HTTP 400", async () => {
    const res = await POST(
      makeJsonPost({
        title: "Valid title",
        priority: 2,
        skill: "data",
        effortPoints: 2.5,
      })
    );

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON with HTTP 400", async () => {
    const res = await POST(makeRawPost("{not valid json"));

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it.each([
    ["null", "null"],
    ["array", "[]"],
    ["string primitive", '"hello"'],
    ["number primitive", "42"],
    ["boolean primitive", "true"],
  ])("rejects a %s request body with HTTP 400", async (_label, rawBody) => {
    const res = await POST(makeRawPost(rawBody));

    expect(res.status).toBe(400);
    expect(mockExecute).not.toHaveBeenCalled();
  });
});
