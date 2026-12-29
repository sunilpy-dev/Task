export type UnassignedReason = "no_matching_skill" | "no_capacity";

export type AssignmentAgent = {
  id: string;
  skills: string[];
  capacity: number;
};

export type AssignmentRequest = {
  id: string;
  priority: number;
  createdAt: Date | string;
  skill: string;
  effortPoints: number;
  assignedAgentId: string | null;
};

export type AssignmentDecision = {
  requestId: string;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
};

export type AssignmentResult = {
  decisions: AssignmentDecision[];
  /** Number of newly assigned requests in the current run. */
  assignedCount: number;
  unassignedCount: number;
  unassignedRequests: Array<{
    id: string;
    reason: UnassignedReason;
  }>;
};

function compareLexical(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function toTimestampMs(value: Date | string): number {
  if (value instanceof Date) {
    return value.getTime();
  }
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const withZone = /(?:Z|[+-]\d{2}:\d{2})$/.test(normalized)
    ? normalized
    : `${normalized}Z`;
  return new Date(withZone).getTime();
}

export function assignRequests(
  agents: AssignmentAgent[],
  requests: AssignmentRequest[]
): AssignmentResult {
  // Start each agent at full capacity, then subtract effort of all assigned requests.
  const remainingCapacity = new Map<string, number>();
  for (const agent of agents) {
    remainingCapacity.set(agent.id, agent.capacity);
  }

  for (const request of requests) {
    // Checking whether the request is already assigned before reducing capacity
    if (request.assignedAgentId !== null) {
      const current = remainingCapacity.get(request.assignedAgentId);
      if (current !== undefined) {
        remainingCapacity.set(request.assignedAgentId, current - request.effortPoints);
      }
    }
  }

  // Process only unassigned requests, sorted by priority, createdAt, then id.
  const pendingRequests = requests
    .filter((request) => request.assignedAgentId === null)
    .sort((a, b) => {
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      const timeDiff = toTimestampMs(a.createdAt) - toTimestampMs(b.createdAt);
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return compareLexical(a.id, b.id);
    });

  const decisions: AssignmentDecision[] = [];
  const unassignedRequests: Array<{ id: string; reason: UnassignedReason }> = [];
  let assignedCount = 0;

  for (const request of pendingRequests) {
    // Find agents whose skills include the request's required skill.
    const skilledAgents = agents.filter((agent) =>
      agent.skills.includes(request.skill)
    );

    if (skilledAgents.length === 0) {
      decisions.push({
        requestId: request.id,
        assignedAgentId: null,
        unassignedReason: "no_matching_skill",
      });
      unassignedRequests.push({ id: request.id, reason: "no_matching_skill" });
      continue;
    }

    // Keep only skilled agents with enough remaining capacity for this request.
    const eligibleAgents = skilledAgents.filter((agent) => {
      const remaining = remainingCapacity.get(agent.id) ?? 0;
      return remaining >= request.effortPoints;
    });

    if (eligibleAgents.length === 0) {
      decisions.push({
        requestId: request.id,
        assignedAgentId: null,
        unassignedReason: "no_capacity",
      });
      unassignedRequests.push({ id: request.id, reason: "no_capacity" });
      continue;
    }

    // Choose the eligible agent with the most remaining capacity after assignment;
    // break ties by lowest lexical agent ID.
    let selectedAgent = eligibleAgents[0];
    let bestRemainingAfter =
      (remainingCapacity.get(selectedAgent.id) ?? 0) - request.effortPoints;

    for (let i = 1; i < eligibleAgents.length; i++) {
      const candidate = eligibleAgents[i];
      const candidateRemainingAfter =
        (remainingCapacity.get(candidate.id) ?? 0) - request.effortPoints;

      if (
        candidateRemainingAfter > bestRemainingAfter ||
        (candidateRemainingAfter === bestRemainingAfter &&
          compareLexical(candidate.id, selectedAgent.id) < 0)
      ) {
        selectedAgent = candidate;
        bestRemainingAfter = candidateRemainingAfter;
      }
    }

    // Deduct effort immediately so later requests in this run see updated capacity.
    remainingCapacity.set(selectedAgent.id, bestRemainingAfter);
    assignedCount += 1;

    decisions.push({
      requestId: request.id,
      assignedAgentId: selectedAgent.id,
      unassignedReason: null,
    });
  }

  return {
    decisions,
    assignedCount,
    unassignedCount: unassignedRequests.length,
    unassignedRequests,
  };
}
