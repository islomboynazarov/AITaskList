export type TaskStatus = "PENDING" | "POSTPONED" | "COMPLETED" | "ARCHIVED";
export type Priority = "LOW" | "MEDIUM" | "HIGH";

export class AppError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const ALLOWED_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  PENDING: ["COMPLETED", "POSTPONED", "ARCHIVED"],
  POSTPONED: ["PENDING", "COMPLETED", "ARCHIVED"],
  COMPLETED: ["PENDING", "ARCHIVED"],
  ARCHIVED: [],
};

export function isTaskStatus(value: unknown): value is TaskStatus {
  return (
    value === "PENDING" ||
    value === "POSTPONED" ||
    value === "COMPLETED" ||
    value === "ARCHIVED"
  );
}

export function assertNotArchivedForEdit(currentStatus: TaskStatus): void {
  if (currentStatus === "ARCHIVED") {
    throw new AppError(409, "Archived tasks cannot be edited");
  }
}

export function assertStatusTransition(
  currentStatus: TaskStatus,
  nextStatus: TaskStatus
): void {
  if (currentStatus === nextStatus) {
    return;
  }
  if (currentStatus === "ARCHIVED") {
    throw new AppError(409, "Archived tasks cannot transition to another status");
  }
  const allowed = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      409,
      `Invalid status transition: ${currentStatus} -> ${nextStatus}`
    );
  }
}

export function parseAndValidateNewDueDate(newDueDate: unknown): Date {
  if (typeof newDueDate !== "string") {
    throw new AppError(400, "newDueDate must be a valid ISO date string");
  }
  const date = new Date(newDueDate);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, "newDueDate must be a valid ISO date string");
  }
  if (date.getTime() <= Date.now()) {
    throw new AppError(400, "newDueDate must be strictly in the future");
  }
  return date;
}

export function applyPostpone(
  currentStatus: TaskStatus,
  postponeCount: number,
  newDueDate: unknown
): { status: TaskStatus; dueDate: Date; postponeCount: number } {
  assertStatusTransition(currentStatus, "POSTPONED");
  const dueDate = parseAndValidateNewDueDate(newDueDate);
  return {
    status: "POSTPONED",
    dueDate,
    postponeCount: postponeCount + 1,
  };
}
