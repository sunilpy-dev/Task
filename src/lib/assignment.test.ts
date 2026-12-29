import { describe, expect, it } from "vitest";
import {
  assignRequests,
  type AssignmentAgent,
  type AssignmentRequest,
} from "./assignment";

describe("assignRequests", () => {
  it("leaves request unassigned with no_matching_skill when no agent has the skill", () => {
    const agents: AssignmentAgent[] = [
      { id: "A1", skills: ["api", "ui"], capacity: 5 },
      { id: "A2", skills: ["data"], capacity: 5 },
    ];
    const requests: AssignmentRequest[] = [
      {
        id: "R1",
        priority: 1,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "security",
        effortPoints: 1,
        assignedAgentId: null,
      },
    ];

    const result = assignRequests(agents, requests);

    expect(result.assignedCount).toBe(0);
    expect(result.unassignedCount).toBe(1);
    expect(result.unassignedRequests).toEqual([
      { id: "R1", reason: "no_matching_skill" },
    ]);
    expect(result.decisions).toEqual([
      {
        requestId: "R1",
        assignedAgentId: null,
        unassignedReason: "no_matching_skill",
      },
    ]);
  });

  it("leaves request unassigned with no_capacity when skilled agent lacks capacity", () => {
    const agents: AssignmentAgent[] = [
      { id: "A1", skills: ["api"], capacity: 2 },
    ];
    const requests: AssignmentRequest[] = [
      {
        id: "R1",
        priority: 1,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "api",
        effortPoints: 3,
        assignedAgentId: null,
      },
    ];

    const result = assignRequests(agents, requests);

    expect(result.assignedCount).toBe(0);
    expect(result.unassignedCount).toBe(1);
    expect(result.unassignedRequests).toEqual([
      { id: "R1", reason: "no_capacity" },
    ]);
    expect(result.decisions).toEqual([
      {
        requestId: "R1",
        assignedAgentId: null,
        unassignedReason: "no_capacity",
      },
    ]);
  });

  it("breaks ties by selecting the eligible agent with the lowest lexical ID", () => {
    const agents: AssignmentAgent[] = [
      { id: "A2", skills: ["api"], capacity: 4 },
      { id: "A1", skills: ["api"], capacity: 4 },
    ];
    const requests: AssignmentRequest[] = [
      {
        id: "R1",
        priority: 1,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "api",
        effortPoints: 2,
        assignedAgentId: null,
      },
    ];

    const result = assignRequests(agents, requests);

    expect(result.assignedCount).toBe(1);
    expect(result.unassignedCount).toBe(0);
    expect(result.decisions).toEqual([
      { requestId: "R1", assignedAgentId: "A1", unassignedReason: null },
    ]);
  });

  it("processes priority 1 before 2 and priority 2 before 3", () => {
    const agents: AssignmentAgent[] = [
      { id: "A1", skills: ["api"], capacity: 4 },
    ];
    const requests: AssignmentRequest[] = [
      {
        id: "R3",
        priority: 3,
        createdAt: "2026-11-10T08:00:00.000Z",
        skill: "api",
        effortPoints: 2,
        assignedAgentId: null,
      },
      {
        id: "R2",
        priority: 2,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "api",
        effortPoints: 2,
        assignedAgentId: null,
      },
      {
        id: "R1",
        priority: 1,
        createdAt: "2026-11-10T10:00:00.000Z",
        skill: "api",
        effortPoints: 2,
        assignedAgentId: null,
      },
    ];

    const result = assignRequests(agents, requests);

    // Order processed: R1 (p1) -> assigned, R2 (p2) -> assigned, R3 (p3) -> no_capacity.
    expect(result.decisions).toEqual([
      { requestId: "R1", assignedAgentId: "A1", unassignedReason: null },
      { requestId: "R2", assignedAgentId: "A1", unassignedReason: null },
      {
        requestId: "R3",
        assignedAgentId: null,
        unassignedReason: "no_capacity",
      },
    ]);
  });

  it("orders equal-priority requests by createdAt ascending", () => {
    const agents: AssignmentAgent[] = [
      { id: "A1", skills: ["ui"], capacity: 2 },
    ];
    const requests: AssignmentRequest[] = [
      {
        id: "R1",
        priority: 2,
        createdAt: "2026-11-10T10:00:00.000Z",
        skill: "ui",
        effortPoints: 2,
        assignedAgentId: null,
      },
      {
        id: "R2",
        priority: 2,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "ui",
        effortPoints: 2,
        assignedAgentId: null,
      },
    ];

    const result = assignRequests(agents, requests);

    expect(result.decisions).toEqual([
      { requestId: "R2", assignedAgentId: "A1", unassignedReason: null },
      {
        requestId: "R1",
        assignedAgentId: null,
        unassignedReason: "no_capacity",
      },
    ]);
  });

  it("orders equal-priority and equal-timestamp requests by ID ascending", () => {
    const agents: AssignmentAgent[] = [
      { id: "A1", skills: ["data"], capacity: 2 },
    ];
    const requests: AssignmentRequest[] = [
      {
        id: "R20",
        priority: 2,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "data",
        effortPoints: 2,
        assignedAgentId: null,
      },
      {
        id: "R10",
        priority: 2,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "data",
        effortPoints: 2,
        assignedAgentId: null,
      },
    ];

    const result = assignRequests(agents, requests);

    expect(result.decisions).toEqual([
      { requestId: "R10", assignedAgentId: "A1", unassignedReason: null },
      {
        requestId: "R20",
        assignedAgentId: null,
        unassignedReason: "no_capacity",
      },
    ]);
  });

  it("accounts for previously assigned request effort and leaves those assignments untouched", () => {
    const agents: AssignmentAgent[] = [
      { id: "A1", skills: ["api"], capacity: 4 },
      { id: "A2", skills: ["api"], capacity: 4 },
    ];
    const requests: AssignmentRequest[] = [
      {
        id: "R-EXISTING",
        priority: 1,
        createdAt: "2026-11-10T08:00:00.000Z",
        skill: "api",
        effortPoints: 3,
        assignedAgentId: "A1",
      },
      {
        id: "R-NEW-1",
        priority: 1,
        createdAt: "2026-11-10T09:00:00.000Z",
        skill: "api",
        effortPoints: 2,
        assignedAgentId: null,
      },
      {
        id: "R-NEW-2",
        priority: 2,
        createdAt: "2026-11-10T09:10:00.000Z",
        skill: "api",
        effortPoints: 3,
        assignedAgentId: null,
      },
    ];

    const result = assignRequests(agents, requests);

    // Remaining before run: A1=1, A2=4.
    // R-NEW-1 (effort 2) goes to A2 (leaving A2=2); A1 only has 1 left.
    // R-NEW-2 (effort 3) cannot fit on either agent.
    // R-EXISTING is not included in decisions.
    expect(result.assignedCount).toBe(1);
    expect(result.unassignedCount).toBe(1);
    expect(result.decisions).toEqual([
      { requestId: "R-NEW-1", assignedAgentId: "A2", unassignedReason: null },
      {
        requestId: "R-NEW-2",
        assignedAgentId: null,
        unassignedReason: "no_capacity",
      },
    ]);
  });

  it("is idempotent when re-run with the resulting assignment state", () => {
    const agents: AssignmentAgent[] = [
      { id: "A1", skills: ["api", "ui"], capacity: 4 },
      { id: "A2", skills: ["api", "data"], capacity: 5 },
      { id: "A3", skills: ["ui", "data"], capacity: 3 },
    ];
    const initialRequests: AssignmentRequest[] = [
      { id: "R101", priority: 1, createdAt: "2026-11-10 09:00:00", skill: "api", effortPoints: 3, assignedAgentId: null },
      { id: "R102", priority: 2, createdAt: "2026-11-10 09:10:00", skill: "ui", effortPoints: 2, assignedAgentId: null },
      { id: "R103", priority: 1, createdAt: "2026-11-10 09:20:00", skill: "data", effortPoints: 2, assignedAgentId: null },
      { id: "R104", priority: 3, createdAt: "2026-11-10 09:30:00", skill: "api", effortPoints: 1, assignedAgentId: null },
      { id: "R105", priority: 1, createdAt: "2026-11-10 09:40:00", skill: "security", effortPoints: 1, assignedAgentId: null },
      { id: "R106", priority: 2, createdAt: "2026-11-10 09:50:00", skill: "api", effortPoints: 3, assignedAgentId: null },
      { id: "R107", priority: 2, createdAt: "2026-11-10 10:00:00", skill: "ui", effortPoints: 2, assignedAgentId: null },
      { id: "R108", priority: 2, createdAt: "2026-11-10 10:10:00", skill: "data", effortPoints: 3, assignedAgentId: null },
      { id: "R109", priority: 3, createdAt: "2026-11-10 10:20:00", skill: "data", effortPoints: 1, assignedAgentId: null },
    ];

    const firstRun = assignRequests(agents, initialRequests);
    expect(firstRun.assignedCount).toBe(6);
    expect(firstRun.unassignedCount).toBe(3);

    const assignedById = new Map(
      firstRun.decisions.map((d) => [d.requestId, d.assignedAgentId])
    );
    const afterFirstRun = initialRequests.map((req) => ({
      ...req,
      assignedAgentId: assignedById.get(req.id) ?? req.assignedAgentId,
    }));

    const secondRun = assignRequests(agents, afterFirstRun);

    expect(secondRun.assignedCount).toBe(0);
    expect(secondRun.unassignedCount).toBe(3);
    expect(secondRun.unassignedRequests).toEqual(firstRun.unassignedRequests);
    expect(secondRun.decisions).toEqual([
      { requestId: "R105", assignedAgentId: null, unassignedReason: "no_matching_skill" },
      { requestId: "R106", assignedAgentId: null, unassignedReason: "no_capacity" },
      { requestId: "R108", assignedAgentId: null, unassignedReason: "no_capacity" },
    ]);
  });
});
