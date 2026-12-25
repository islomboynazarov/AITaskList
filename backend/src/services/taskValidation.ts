import { AppError, Priority, TaskStatus } from "./TaskStateMachine";

const VALID_PRIORITIES: Priority[] = ["LOW", "MEDIUM", "HIGH"];
const VALID_STATUSES: TaskStatus[] = ["PENDING", "POSTPONED", "COMPLETED", "ARCHIVED"];

export function isValidPriority(value: unknown): value is Priority {
  return typeof value === "string" && VALID_PRIORITIES.includes(value as Priority);
}

export function isValidStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && VALID_STATUSES.includes(value as TaskStatus);
}

export function validateTitle(title: unknown): string {
  if (typeof title !== "string") {
    throw new AppError(400, "Title is required");
  }
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    throw new AppError(400, "Title is required");
  }
  if (trimmed.length > 120) {
    throw new AppError(400, "Title must be 120 characters or fewer");
  }
  return trimmed;
}

export function validateOptionalNotes(notes: unknown): string | null | undefined {
  if (notes === undefined) return undefined;
  if (notes === null) return null;
  if (typeof notes !== "string") {
    throw new AppError(400, "Notes must be a string");
  }
  return notes;
}

export function validateOptionalDueDate(dueDate: unknown): Date | null | undefined {
  if (dueDate === undefined) return undefined;
  if (dueDate === null) return null;
  if (typeof dueDate !== "string") {
    throw new AppError(400, "dueDate must be a valid ISO date string");
  }
  const date = new Date(dueDate);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, "dueDate must be a valid ISO date string");
  }
  return date;
}

export function validatePriority(priority: unknown): Priority {
  if (!isValidPriority(priority)) {
    throw new AppError(400, "Invalid priority");
  }
  return priority;
}

export function validateStatus(status: unknown): TaskStatus {
  if (!isValidStatus(status)) {
    throw new AppError(400, "Invalid status");
  }
  return status;
}

export function validateOptionalPriority(priority: unknown): Priority | undefined {
  if (priority === undefined) return undefined;
  return validatePriority(priority);
}

export function validateOptionalStatus(status: unknown): TaskStatus | undefined {
  if (status === undefined) return undefined;
  return validateStatus(status);
}
