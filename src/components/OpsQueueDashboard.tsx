"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import CreateRequestForm from "./CreateRequestForm";

type Agent = {
  id: string;
  name: string;
  skills: string[];
  capacity: number;
};

type OpsRequest = {
  id: string;
  title: string;
  priority: number;
  createdAt: string;
  skill: string;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: string | null;
};

type AssignmentSummary = {
  assignedCount: number;
  unassignedCount: number;
  unassignedRequests: Array<{
    id: string;
    reason: string;
  }>;
};

type ActiveView = "dashboard" | "create";

const MOBILE_PAGE_SIZE = 5;
const DESKTOP_PAGE_SIZE = 10;

function getPriorityLabel(priority: number): string {
  if (priority === 1) return "High priority";
  if (priority === 2) return "Medium priority";
  return "Low priority";
}

function getPriorityBadgeClass(priority: number): string {
  if (priority === 1) {
    return "border-red-200 bg-red-50 text-red-700";
  }
  if (priority === 2) {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  return "border-gray-200 bg-gray-100 text-gray-700";
}

function getUnassignedReasonLabel(reason: string | null): string {
  if (reason === "no_matching_skill") return "No matching skill";
  if (reason === "no_capacity") return "No available capacity";
  return "Pending assignment";
}

function formatDisplayId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 12)}…` : id;
}

export default function OpsQueueDashboard() {
  const [activeView, setActiveView] = useState<ActiveView>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [agents, setAgents] = useState<Agent[]>([]);
  const [requests, setRequests] = useState<OpsRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assignmentFilter, setAssignmentFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DESKTOP_PAGE_SIZE);

  const [runningAssignment, setRunningAssignment] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [assignmentSummary, setAssignmentSummary] =
    useState<AssignmentSummary | null>(null);

  // page size with Tailwind widow-size (768px): 5 on mobile, 10 on tablet/desktop.
  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");

    function updatePageSize() {
      setPageSize(mediaQuery.matches ? DESKTOP_PAGE_SIZE : MOBILE_PAGE_SIZE);
    }

    updatePageSize();
    mediaQuery.addEventListener("change", updatePageSize);
    return () => mediaQuery.removeEventListener("change", updatePageSize);
  }, []);

  // Close mobile drawer when Escape is pressed.
  useEffect(() => {
    if (!mobileMenuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const loadData = useCallback(async () => {
    setFetchError(null);

    try {
      // Calling the agents and requests APIs together to load the latest queue data
      const [agentsRes, requestsRes] = await Promise.all([
        fetch("/api/agents", { cache: "no-store" }),
        fetch("/api/requests", { cache: "no-store" }),
      ]);

      if (!agentsRes.ok || !requestsRes.ok) {
        throw new Error("Failed to load queue data from the server.");
      }

      const [agentsData, requestsData] = (await Promise.all([
        agentsRes.json(),
        requestsRes.json(),
      ])) as [Agent[], OpsRequest[]];

      setAgents(agentsData);
      setRequests(requestsData);
    } catch {
      setFetchError(
        "Unable to load agents and requests. Please check the server and try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleRunAssignment() {
    setRunningAssignment(true);
    setAssignmentError(null);
    setAssignmentSummary(null);

    try {
      // Running the assignment API here and refreshing the dashboard after it succeeds
      const response = await fetch("/api/assignments", {
        method: "POST",
      });
      const data = await response.json();

      if (!response.ok) {
        setAssignmentError(data?.error ?? "Failed to run assignment.");
        return;
      }

      setAssignmentSummary({
        assignedCount: data.assignedCount,
        unassignedCount: data.unassignedCount,
        unassignedRequests: data.unassignedRequests ?? [],
      });

      await loadData();
    } catch {
      setAssignmentError("Unable to run assignment. Please try again.");
    } finally {
      setRunningAssignment(false);
    }
  }

  function handleNavigate(view: ActiveView) {
    setActiveView(view);
    setMobileMenuOpen(false);
  }

  // Reset to page 1 when filters change so users never stay on an empty page
  function handlePriorityFilterChange(value: string) {
    setPriorityFilter(value);
    setCurrentPage(1);
  }

  function handleAssignmentFilterChange(value: string) {
    setAssignmentFilter(value);
    setCurrentPage(1);
  }

  function handleClearFilters() {
    setPriorityFilter("all");
    setAssignmentFilter("all");
    setCurrentPage(1);
  }

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const agent of agents) {
      map.set(agent.id, agent.name);
    }
    return map;
  }, [agents]);

  const agentWorkloads = useMemo(() => {
    const usedByAgent = new Map<string, number>();
    for (const req of requests) {
      if (req.assignedAgentId !== null) {
        usedByAgent.set(
          req.assignedAgentId,
          (usedByAgent.get(req.assignedAgentId) ?? 0) + req.effortPoints
        );
      }
    }

    return agents.map((agent) => {
      const rawUsed = usedByAgent.get(agent.id) ?? 0;
      // displayed values so workload bars never exceed 100% or go below 0.
      const usedCapacity = Math.min(rawUsed, agent.capacity);
      const remainingCapacity = Math.max(agent.capacity - rawUsed, 0);
      const utilizationPercent =
        agent.capacity > 0
          ? Math.min(Math.round((usedCapacity / agent.capacity) * 100), 100)
          : 0;

      return {
        ...agent,
        usedCapacity,
        remainingCapacity,
        utilizationPercent,
      };
    });
  }, [agents, requests]);

  const stats = useMemo(() => {
    const total = requests.length;
    const assigned = requests.filter((r) => r.assignedAgentId !== null).length;
    const unassigned = total - assigned;
    return { total, assigned, unassigned };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (priorityFilter !== "all" && req.priority !== Number(priorityFilter)) {
        return false;
      }
      if (assignmentFilter === "assigned" && req.assignedAgentId === null) {
        return false;
      }
      if (assignmentFilter === "unassigned" && req.assignedAgentId !== null) {
        return false;
      }
      return true;
    });
  }, [requests, priorityFilter, assignmentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / pageSize));
  // currentPage so narrowing filters or resizing never lands on a missing page.
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredRequests.length);
  const paginatedRequests = filteredRequests.slice(startIndex, endIndex);
  const showPagination = filteredRequests.length > pageSize;

  const hasActiveFilters =
    priorityFilter !== "all" || assignmentFilter !== "all";

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: "dashboard", label: "Dashboard" },
    { id: "create", label: "Create Request" },
  ];

  function renderNavLinks() {
    return (
      <nav aria-label="Main navigation" className="space-y-1">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none ${
                isActive
                  ? "bg-blue-50 text-blue-700"
                  : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"
              }`}
            >
              {item.id === "dashboard" ? (
                <svg
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="14" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v8M8 12h8" />
                </svg>
              )}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-gray-50 lg:flex lg:h-screen lg:overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:h-full lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-gray-200 lg:bg-white">
        <div className="flex shrink-0 items-center gap-2.5 border-b border-gray-200 px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            Q
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-gray-900">
              QuickOps
            </p>
            <p className="text-xs leading-tight text-gray-500">Ops Queue</p>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          {renderNavLinks()}
        </div>
      </aside>

      {/* Mobile / Tablet Top Bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            Q
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-gray-900">
              QuickOps
            </p>
            <p className="text-xs leading-tight text-gray-500">Ops Queue</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-sidebar"
          className="inline-flex items-center justify-center rounded-lg border border-gray-200 bg-white p-2 text-gray-700 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none"
        >
          {mobileMenuOpen ? (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile / Tablet Slide-out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-gray-900/40"
          />
          <aside
            id="mobile-sidebar"
            className="relative z-50 flex h-full w-64 max-w-[80vw] flex-col border-r border-gray-200 bg-white shadow-lg"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
                  Q
                </div>
                <div>
                  <p className="text-sm font-semibold leading-tight text-gray-900">
                    QuickOps
                  </p>
                  <p className="text-xs leading-tight text-gray-500">
                    Ops Queue
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
              {renderNavLinks()}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 lg:h-full lg:overflow-y-auto lg:overscroll-contain">
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activeView === "create" ? (
            <>
              <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
                    Create Request
                  </h1>
                  <p className="mt-1 text-sm text-gray-500">
                    Submit a new request to the operations queue.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigate("dashboard")}
                  className="inline-flex shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none"
                >
                  Back to Dashboard
                </button>
              </header>

              <div className="max-w-2xl">
                <CreateRequestForm onCreated={loadData} />
              </div>
            </>
          ) : (
            <>
              {/* Dashboard Header */}
              <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
                    Dashboard
                  </h1>
                  <p className="mt-1 text-sm text-gray-500">
                    Monitor agent capacity, manage incoming requests, and run
                    deterministic queue assignment.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRunAssignment}
                  disabled={runningAssignment || loading}
                  className="inline-flex shrink-0 items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-600/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {runningAssignment ? "Running assignment..." : "Run Assignment"}
                </button>
              </header>

              {/* Fetch Error showing */}
              {fetchError && (
                <div
                  role="alert"
                  className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
                >
                  <p>{fetchError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      void loadData();
                    }}
                    className="inline-flex shrink-0 items-center justify-center rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:outline-none"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Assignment Feedback */}
              {assignmentError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                  {assignmentError}
                </div>
              )}

              {assignmentSummary && (
                <div
                  role="status"
                  className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <p className="font-medium">
                      {assignmentSummary.assignedCount === 0
                        ? "No new requests were assigned (existing assignments preserved)."
                        : `Assigned ${assignmentSummary.assignedCount} new ${
                            assignmentSummary.assignedCount === 1
                              ? "request"
                              : "requests"
                          }.`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setAssignmentSummary(null)}
                      className="self-start text-xs font-medium text-blue-700 underline hover:text-blue-900 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none sm:self-auto"
                    >
                      Dismiss
                    </button>
                  </div>

                  {assignmentSummary.unassignedRequests.length > 0 && (
                    <div className="mt-2.5 border-t border-blue-200/80 pt-2.5">
                      <p className="text-xs font-medium text-blue-800">
                        Remaining unassigned ({assignmentSummary.unassignedCount}):
                      </p>
                      <ul className="mt-1.5 flex flex-wrap gap-2">
                        {assignmentSummary.unassignedRequests.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs text-gray-700"
                          >
                            <span className="font-mono font-medium text-gray-900">
                              {item.id}
                            </span>
                            <span className="mx-1.5 text-gray-300">·</span>
                            <span>{getUnassignedReasonLabel(item.reason)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {loading ? (
                <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
                  Loading dashboard data...
                </div>
              ) : (
                <>
                  {/* Overview Statistics */}
                  <section
                    aria-label="Queue overview statistics"
                    className="grid grid-cols-1 gap-4 sm:grid-cols-3"
                  >
                    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
                      <p className="text-sm font-medium text-gray-500">
                        Total Requests
                      </p>
                      <p className="mt-2 text-3xl font-semibold tabular-nums text-gray-900">
                        {stats.total}
                      </p>
                    </div>

                    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
                      <p className="text-sm font-medium text-gray-500">
                        Assigned
                      </p>
                      <p className="mt-2 text-3xl font-semibold tabular-nums text-emerald-700">
                        {stats.assigned}
                      </p>
                    </div>

                    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
                      <p className="text-sm font-medium text-gray-500">
                        Unassigned
                      </p>
                      <p className="mt-2 text-3xl font-semibold tabular-nums text-amber-700">
                        {stats.unassigned}
                      </p>
                    </div>
                  </section>

                  {/* Agent Workload */}
                  <section aria-labelledby="agents-heading">
                    <div className="mb-3 flex items-center justify-between">
                      <h2
                        id="agents-heading"
                        className="text-base font-semibold text-gray-900"
                      >
                        Agent Workload
                      </h2>
                      <span className="text-xs text-gray-500">
                        {agents.length} {agents.length === 1 ? "agent" : "agents"}
                      </span>
                    </div>

                    {agentWorkloads.length === 0 ? (
                      <div className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-500">
                        No agents found.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {agentWorkloads.map((agent) => (
                          <article
                            key={agent.id}
                            className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="text-base font-semibold text-gray-900">
                                  {agent.name}
                                </h3>
                                <p className="font-mono text-xs text-gray-500">
                                  ID: {agent.id}
                                </p>
                              </div>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                  agent.remainingCapacity === 0
                                    ? "border-amber-200 bg-amber-50 text-amber-700"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                {agent.remainingCapacity === 0
                                  ? "Full"
                                  : `${agent.remainingCapacity} left`}
                              </span>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {agent.skills.map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs font-medium text-gray-700"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>

                            <div className="mt-4">
                              <div className="mb-1.5 flex items-center justify-between text-xs text-gray-600">
                                <span>
                                  Used:{" "}
                                  <strong className="font-medium text-gray-900">
                                    {agent.usedCapacity}
                                  </strong>{" "}
                                  / {agent.capacity}
                                </span>
                                <span className="tabular-nums">
                                  {agent.utilizationPercent}%
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`${agent.name} capacity usage`}
                                aria-valuenow={agent.usedCapacity}
                                aria-valuemin={0}
                                aria-valuemax={agent.capacity}
                                className="h-2 w-full overflow-hidden rounded-full bg-gray-100"
                              >
                                <div
                                  className={`h-full rounded-full ${
                                    agent.utilizationPercent >= 100
                                      ? "bg-amber-500"
                                      : "bg-blue-600"
                                  }`}
                                  style={{
                                    width: `${agent.utilizationPercent}%`,
                                  }}
                                />
                              </div>
                              <p className="mt-1.5 text-xs text-gray-500">
                                Remaining capacity: {agent.remainingCapacity} /{" "}
                                {agent.capacity}
                              </p>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Requests Queue */}
                  <section
                    aria-labelledby="requests-heading"
                    className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xs"
                  >
                    <div className="flex flex-col gap-4 border-b border-gray-200 p-4 sm:p-5 md:flex-row md:items-end md:justify-between">
                      <div>
                        <h2
                          id="requests-heading"
                          className="text-base font-semibold text-gray-900"
                        >
                          Requests Queue
                        </h2>
                        <p className="mt-1 text-xs text-gray-500">
                          {filteredRequests.length === 0
                            ? `Showing 0 of ${requests.length} ${
                                requests.length === 1 ? "request" : "requests"
                              }`
                            : `Showing ${startIndex + 1}–${endIndex} of ${
                                filteredRequests.length
                              } ${
                                filteredRequests.length === 1
                                  ? "request"
                                  : "requests"
                              }${
                                hasActiveFilters
                                  ? ` (filtered from ${requests.length})`
                                  : ""
                              }`}
                        </p>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div>
                          <label
                            htmlFor="filter-priority"
                            className="mb-1 block text-xs font-medium text-gray-600"
                          >
                            Priority
                          </label>
                          <select
                            id="filter-priority"
                            value={priorityFilter}
                            onChange={(e) =>
                              handlePriorityFilterChange(e.target.value)
                            }
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20 focus-visible:outline-none sm:w-44"
                          >
                            <option value="all">All priorities</option>
                            <option value="1">Priority 1 (High)</option>
                            <option value="2">Priority 2 (Medium)</option>
                            <option value="3">Priority 3 (Low)</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="filter-assignment"
                            className="mb-1 block text-xs font-medium text-gray-600"
                          >
                            Assignment
                          </label>
                          <select
                            id="filter-assignment"
                            value={assignmentFilter}
                            onChange={(e) =>
                              handleAssignmentFilterChange(e.target.value)
                            }
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/20 focus-visible:outline-none sm:w-40"
                          >
                            <option value="all">All requests</option>
                            <option value="assigned">Assigned</option>
                            <option value="unassigned">Unassigned</option>
                          </select>
                        </div>

                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={handleClearFilters}
                            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {filteredRequests.length === 0 ? (
                      <div className="p-8 text-center text-sm text-gray-500">
                        {requests.length === 0
                          ? "No requests in the queue yet."
                          : "No requests match the selected filters."}
                      </div>
                    ) : (
                      <>
                        {/* Mobile Cards ( 768px) */}
                        <div className="space-y-3 p-4 md:hidden">
                          {paginatedRequests.map((req) => {
                            const isAssigned = req.assignedAgentId !== null;
                            const agentName = req.assignedAgentId
                              ? agentNameById.get(req.assignedAgentId)
                              : null;

                            return (
                              <article
                                key={req.id}
                                className="rounded-lg border border-gray-200 bg-white p-4"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span
                                    title={req.id}
                                    className="font-mono text-xs font-medium text-gray-500"
                                  >
                                    {formatDisplayId(req.id)}
                                  </span>
                                  <span
                                    className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${getPriorityBadgeClass(
                                      req.priority
                                    )}`}
                                  >
                                    {getPriorityLabel(req.priority)}
                                  </span>
                                </div>

                                <h3 className="mt-2 text-sm font-semibold break-words text-gray-900">
                                  {req.title}
                                </h3>

                                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                                  <span className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 font-medium text-gray-700">
                                    Skill: {req.skill}
                                  </span>
                                  <span className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 font-medium text-gray-700">
                                    Effort: {req.effortPoints}
                                  </span>
                                </div>

                                <dl className="mt-3 space-y-1.5 border-t border-gray-100 pt-3 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <dt className="text-gray-500">
                                      Assigned agent
                                    </dt>
                                    <dd className="font-medium text-gray-800">
                                      {isAssigned
                                        ? agentName
                                          ? `${agentName} (${req.assignedAgentId})`
                                          : req.assignedAgentId
                                        : "Unassigned"}
                                    </dd>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <dt className="text-gray-500">Status</dt>
                                    <dd>
                                      <span
                                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                                          isAssigned
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                            : "border-amber-200 bg-amber-50 text-amber-700"
                                        }`}
                                      >
                                        {isAssigned ? "Assigned" : "Unassigned"}
                                      </span>
                                    </dd>
                                  </div>
                                  {!isAssigned && (
                                    <div className="flex items-center justify-between gap-2">
                                      <dt className="text-gray-500">Reason</dt>
                                      <dd className="text-right font-medium text-gray-700">
                                        {getUnassignedReasonLabel(
                                          req.unassignedReason
                                        )}
                                      </dd>
                                    </div>
                                  )}
                                </dl>
                              </article>
                            );
                          })}
                        </div>

                        {/* Tablet & Desktop Table */}
                        <div className="hidden md:block">
                          <table className="w-full table-fixed divide-y divide-gray-200 text-left text-xs lg:table-auto lg:text-sm">
                            <thead className="bg-gray-50 text-[11px] font-medium tracking-wide text-gray-500 uppercase lg:text-xs">
                              <tr>
                                <th
                                  scope="col"
                                  className="w-[8%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  ID
                                </th>
                                <th
                                  scope="col"
                                  className="w-[22%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  Title
                                </th>
                                <th
                                  scope="col"
                                  className="w-[14%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  Priority
                                </th>
                                <th
                                  scope="col"
                                  className="w-[9%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  Skill
                                </th>
                                <th
                                  scope="col"
                                  className="w-[7%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  Effort
                                </th>
                                <th
                                  scope="col"
                                  className="w-[13%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  Assigned Agent
                                </th>
                                <th
                                  scope="col"
                                  className="w-[12%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  Status
                                </th>
                                <th
                                  scope="col"
                                  className="w-[15%] px-2.5 py-2.5 lg:w-auto lg:px-4 lg:py-3"
                                >
                                  Unassigned Reason
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 bg-white">
                              {paginatedRequests.map((req) => {
                                const isAssigned = req.assignedAgentId !== null;
                                const agentName = req.assignedAgentId
                                  ? agentNameById.get(req.assignedAgentId)
                                  : null;

                                return (
                                  <tr
                                    key={req.id}
                                    className="hover:bg-gray-50/70"
                                  >
                                    <td
                                      title={req.id}
                                      className="truncate px-2.5 py-2.5 font-mono text-[11px] font-medium text-gray-700 lg:px-4 lg:py-3 lg:text-xs"
                                    >
                                      {formatDisplayId(req.id)}
                                    </td>
                                    <td className="px-2.5 py-2.5 font-medium break-words text-gray-900 lg:px-4 lg:py-3">
                                      {req.title}
                                    </td>
                                    <td className="px-2.5 py-2.5 lg:px-4 lg:py-3">
                                      <span
                                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap lg:px-2.5 lg:text-xs ${getPriorityBadgeClass(
                                          req.priority
                                        )}`}
                                      >
                                        {getPriorityLabel(req.priority)}
                                      </span>
                                    </td>
                                    <td className="px-2.5 py-2.5 lg:px-4 lg:py-3">
                                      <span className="inline-flex rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] font-medium text-gray-700 lg:px-2 lg:text-xs">
                                        {req.skill}
                                      </span>
                                    </td>
                                    <td className="px-2.5 py-2.5 tabular-nums text-gray-700 lg:px-4 lg:py-3">
                                      {req.effortPoints}
                                    </td>
                                    <td className="px-2.5 py-2.5 break-words text-gray-700 lg:px-4 lg:py-3 lg:whitespace-nowrap">
                                      {isAssigned
                                        ? agentName
                                          ? `${agentName} (${req.assignedAgentId})`
                                          : req.assignedAgentId
                                        : "—"}
                                    </td>
                                    <td className="px-2.5 py-2.5 lg:px-4 lg:py-3">
                                      <span
                                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap lg:px-2.5 lg:text-xs ${
                                          isAssigned
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                            : "border-amber-200 bg-amber-50 text-amber-700"
                                        }`}
                                      >
                                        {isAssigned ? "Assigned" : "Unassigned"}
                                      </span>
                                    </td>
                                    <td className="px-2.5 py-2.5 break-words text-gray-600 lg:px-4 lg:py-3 lg:whitespace-nowrap">
                                      {isAssigned
                                        ? "—"
                                        : getUnassignedReasonLabel(
                                            req.unassignedReason
                                          )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Pagination Controls */}
                        {showPagination && (
                          <nav
                            aria-label="Requests pagination"
                            className="flex flex-col gap-3 border-t border-gray-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                          >
                            <p className="text-xs text-gray-600">
                              Page{" "}
                              <span className="font-medium text-gray-900">
                                {safeCurrentPage}
                              </span>{" "}
                              of{" "}
                              <span className="font-medium text-gray-900">
                                {totalPages}
                              </span>
                            </p>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setCurrentPage(Math.max(1, safeCurrentPage - 1))
                                }
                                disabled={safeCurrentPage <= 1}
                                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Previous
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setCurrentPage(
                                    Math.min(totalPages, safeCurrentPage + 1)
                                  )
                                }
                                disabled={safeCurrentPage >= totalPages}
                                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Next
                              </button>
                            </div>
                          </nav>
                        )}
                      </>
                    )}
                  </section>
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
