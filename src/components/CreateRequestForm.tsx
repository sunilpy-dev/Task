"use client";

import { useState, type FormEvent } from "react";

const SKILL_OPTIONS = ["api", "ui", "data", "security"] as const;

type CreateRequestFormProps = {
  onCreated: () => Promise<void>;
};

export default function CreateRequestForm({ onCreated }: CreateRequestFormProps) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("2");
  const [skill, setSkill] = useState("api");
  const [effortPoints, setEffortPoints] = useState("2");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedTitle = title.trim();
    const parsedPriority = Number(priority);
    const parsedEffort = Number(effortPoints);

    // Doing client-side validation before sending the request to the backend
    if (trimmedTitle.length < 3 || trimmedTitle.length > 120) {
      setError("Title must be between 3 and 120 characters.");
      return;
    }

    if (!Number.isInteger(parsedPriority) || parsedPriority < 1 || parsedPriority > 3) {
      setError("Priority must be 1, 2, or 3.");
      return;
    }

    if (!SKILL_OPTIONS.includes(skill as (typeof SKILL_OPTIONS)[number])) {
      setError("Skill must be one of: api, ui, data, security.");
      return;
    }

    if (!Number.isInteger(parsedEffort) || parsedEffort < 1 || parsedEffort > 5) {
      setError("Effort points must be an integer between 1 and 5.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          priority: parsedPriority,
          skill,
          effortPoints: parsedEffort,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data?.error ?? "Failed to create request.");
        return;
      }

      setTitle("");
      setPriority("2");
      setSkill("api");
      setEffortPoints("2");
      setSuccess(`Request "${data.title}" created as unassigned.`);
      // Updating the dashboard after creating a new request
      await onCreated();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="create-request-heading"
      className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4">
        <h2
          id="create-request-heading"
          className="text-base font-semibold text-gray-900"
        >
          Create Request
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Add a new request to the queue. New requests start unassigned until
          assignment is run.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="request-title"
              className="mb-1.5 block text-sm font-medium text-gray-700"
            >
              Title
            </label>
            <input
              id="request-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Fix payment API"
              maxLength={120}
              required
              disabled={submitting}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500"
            />
          </div>

          <div>
            <label
              htmlFor="request-priority"
              className="mb-1.5 block text-sm font-medium text-gray-700"
            >
              Priority
            </label>
            <select
              id="request-priority"
              name="priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              disabled={submitting}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500"
            >
              <option value="1">1 — High priority</option>
              <option value="2">2 — Medium priority</option>
              <option value="3">3 — Low priority</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="request-skill"
              className="mb-1.5 block text-sm font-medium text-gray-700"
            >
              Required skill
            </label>
            <select
              id="request-skill"
              name="skill"
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              disabled={submitting}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500"
            >
              {SKILL_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="request-effort"
              className="mb-1.5 block text-sm font-medium text-gray-700"
            >
              Effort points
            </label>
            <select
              id="request-effort"
              name="effortPoints"
              value={effortPoints}
              onChange={(e) => setEffortPoints(e.target.value)}
              disabled={submitting}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500"
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={String(value)}>
                  {value} {value === 1 ? "point" : "points"}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        {success && (
          <p
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
          >
            {success}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-800 focus:ring-2 focus:ring-gray-900/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Creating..." : "Create Request"}
          </button>
        </div>
      </form>
    </section>
  );
}
