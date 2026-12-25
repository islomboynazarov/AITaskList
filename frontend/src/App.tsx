import { useCallback, useEffect, useState, type FormEvent } from "react";

type TaskStatus = "PENDING" | "POSTPONED" | "COMPLETED" | "ARCHIVED";
type Priority = "LOW" | "MEDIUM" | "HIGH";

interface Task {
  id: string;
  title: string;
  notes: string | null;
  dueDate: string | null;
  priority: Priority;
  status: TaskStatus;
  postponeCount: number;
  deletedAt: string | null;
  createdAt: string;
}

const API_BASE = "http://localhost:3001/api";
const STATUSES: TaskStatus[] = ["PENDING", "POSTPONED", "COMPLETED", "ARCHIVED"];
const PRIORITIES: Priority[] = ["LOW", "MEDIUM", "HIGH"];

async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }
  return data as T;
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Unexpected error";
}

function formatDate(value: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "ALL">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "ALL">("ALL");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [formError, setFormError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [taskErrors, setTaskErrors] = useState<Record<string, string>>({});
  const [postponeTarget, setPostponeTarget] = useState<string | null>(null);
  const [newDueDate, setNewDueDate] = useState("");

  const loadTasks = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
    const query = params.toString();
    try {
      setListError(null);
      const result = await apiRequest<Task[]>(`/tasks${query ? `?${query}` : ""}`);
      setTasks(result);
    } catch (err) {
      setListError(toErrorMessage(err));
    }
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    try {
      const payload: Record<string, unknown> = {
        title,
        priority,
      };
      if (notes.trim()) payload.notes = notes;
      if (dueDate) payload.dueDate = new Date(dueDate).toISOString();
      await apiRequest<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setTitle("");
      setNotes("");
      setDueDate("");
      setPriority("MEDIUM");
      await loadTasks();
    } catch (err) {
      setFormError(toErrorMessage(err));
    }
  }

  async function runTaskAction(id: string, action: () => Promise<unknown>) {
    setTaskErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      await action();
      await loadTasks();
    } catch (err) {
      setTaskErrors((prev) => ({ ...prev, [id]: toErrorMessage(err) }));
    }
  }

  function handleComplete(id: string) {
    void runTaskAction(id, () =>
      apiRequest<Task>(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "COMPLETED" }),
      })
    );
  }

  function handleReopen(id: string) {
    void runTaskAction(id, () =>
      apiRequest<Task>(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "PENDING" }),
      })
    );
  }

  function handleArchive(id: string) {
    void runTaskAction(id, () =>
      apiRequest<Task>(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "ARCHIVED" }),
      })
    );
  }

  function handlePostpone(id: string) {
    const payload = newDueDate ? { newDueDate: new Date(newDueDate).toISOString() } : {};
    void runTaskAction(id, async () => {
      await apiRequest<Task>(`/tasks/${id}/postpone`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setPostponeTarget(null);
      setNewDueDate("");
    });
  }

  function handleDelete(id: string) {
    void runTaskAction(id, () =>
      apiRequest<Task>(`/tasks/${id}`, { method: "DELETE" })
    );
  }

  return (
    <main>
      <h1>Smart Tasklist</h1>

      <section>
        <h2>New Task</h2>
        <form onSubmit={handleCreate}>
          <label>
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
            />
          </label>
          <label>
            Notes
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <label>
            Due date
            <input
              type="datetime-local"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Create</button>
        </form>
        {formError && <p role="alert">{formError}</p>}
      </section>

      <section>
        <h2>Filters</h2>
        <label>
          Status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TaskStatus | "ALL")}
          >
            <option value="ALL">ALL</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as Priority | "ALL")}
          >
            <option value="ALL">ALL</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void loadTasks()}>
          Refresh
        </button>
        {listError && <p role="alert">{listError}</p>}
      </section>

      <section>
        <h2>Tasks ({tasks.length})</h2>
        {tasks.length === 0 ? (
          <p>No tasks</p>
        ) : (
          <ul>
            {tasks.map((task) => (
              <li key={task.id}>
                <strong>{task.title}</strong> [{task.status}] ({task.priority})
                {task.notes && <p>{task.notes}</p>}
                <p>
                  Due: {formatDate(task.dueDate)} | Postponed: {task.postponeCount} | Created:{" "}
                  {formatDate(task.createdAt)}
                </p>
                <button type="button" onClick={() => handleComplete(task.id)}>
                  Complete
                </button>
                <button type="button" onClick={() => handleReopen(task.id)}>
                  Reopen
                </button>
                <button type="button" onClick={() => handleArchive(task.id)}>
                  Archive
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPostponeTarget(postponeTarget === task.id ? null : task.id);
                    setNewDueDate("");
                  }}
                >
                  Postpone
                </button>
                <button type="button" onClick={() => handleDelete(task.id)}>
                  Delete
                </button>
                {postponeTarget === task.id && (
                  <div>
                    <label>
                      New due date
                      <input
                        type="datetime-local"
                        value={newDueDate}
                        onChange={(e) => setNewDueDate(e.target.value)}
                      />
                    </label>
                    <button type="button" onClick={() => handlePostpone(task.id)}>
                      Confirm postpone
                    </button>
                  </div>
                )}
                {taskErrors[task.id] && <p role="alert">{taskErrors[task.id]}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
