import { describe, expect, it, vi, afterEach } from "vitest";
import {
  AppError,
  applyPostpone,
  assertNotArchivedForEdit,
  assertStatusTransition,
  parseAndValidateNewDueDate,
} from "../src/services/TaskStateMachine";
import {
  validateOptionalDueDate,
  validateOptionalNotes,
  validateOptionalPriority,
  validateOptionalStatus,
  validatePriority,
  validateStatus,
  validateTitle,
} from "../src/services/taskValidation";

describe("TaskStateMachine transitions", () => {
  it("allows all legal transitions from PENDING", () => {
    expect(() => assertStatusTransition("PENDING", "COMPLETED")).not.toThrow();
    expect(() => assertStatusTransition("PENDING", "POSTPONED")).not.toThrow();
    expect(() => assertStatusTransition("PENDING", "ARCHIVED")).not.toThrow();
  });

  it("allows all legal transitions from POSTPONED", () => {
    expect(() => assertStatusTransition("POSTPONED", "PENDING")).not.toThrow();
    expect(() => assertStatusTransition("POSTPONED", "COMPLETED")).not.toThrow();
    expect(() => assertStatusTransition("POSTPONED", "ARCHIVED")).not.toThrow();
  });

  it("allows all legal transitions from COMPLETED", () => {
    expect(() => assertStatusTransition("COMPLETED", "PENDING")).not.toThrow();
    expect(() => assertStatusTransition("COMPLETED", "ARCHIVED")).not.toThrow();
  });

  it("allows same-status no-op", () => {
    expect(() => assertStatusTransition("PENDING", "PENDING")).not.toThrow();
    expect(() => assertStatusTransition("POSTPONED", "POSTPONED")).not.toThrow();
    expect(() => assertStatusTransition("COMPLETED", "COMPLETED")).not.toThrow();
    expect(() => assertStatusTransition("ARCHIVED", "ARCHIVED")).not.toThrow();
  });

  it("rejects illegal transitions with 409", () => {
    expect(() => assertStatusTransition("COMPLETED", "POSTPONED")).toThrowError(AppError);
    try {
      assertStatusTransition("COMPLETED", "POSTPONED");
    } catch (e) {
      const err = e as AppError;
      expect(err.statusCode).toBe(409);
      expect(err.message).toMatch(/Invalid status transition/);
    }

    expect(() => assertStatusTransition("ARCHIVED", "PENDING")).toThrowError(AppError);
    try {
      assertStatusTransition("ARCHIVED", "PENDING");
    } catch (e) {
      const err = e as AppError;
      expect(err.statusCode).toBe(409);
    }
  });

  it("rejects edits on ARCHIVED tasks", () => {
    expect(() => assertNotArchivedForEdit("ARCHIVED")).toThrowError(AppError);
    try {
      assertNotArchivedForEdit("ARCHIVED");
    } catch (e) {
      const err = e as AppError;
      expect(err.statusCode).toBe(409);
      expect(err.message).toMatch(/Archived tasks cannot be edited/);
    }
    expect(() => assertNotArchivedForEdit("PENDING")).not.toThrow();
  });
});

describe("postpone rules", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("requires a valid ISO future date and returns postponed state", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const result = applyPostpone("PENDING", 0, "2026-01-02T00:00:00.000Z");
    expect(result.status).toBe("POSTPONED");
    expect(result.postponeCount).toBe(1);
    expect(result.dueDate.toISOString()).toBe("2026-01-02T00:00:00.000Z");
  });

  it("increments postponeCount from existing value", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const result = applyPostpone("POSTPONED", 2, "2026-01-03T00:00:00.000Z");
    expect(result.postponeCount).toBe(3);
  });

  it("rejects non-future dates and invalid dates with 400", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    expect(() => parseAndValidateNewDueDate("2025-12-31T23:59:59.000Z")).toThrowError(AppError);
    expect(() => parseAndValidateNewDueDate("2026-01-01T00:00:00.000Z")).toThrowError(AppError);
    expect(() => parseAndValidateNewDueDate("not-a-date")).toThrowError(AppError);
    expect(() => parseAndValidateNewDueDate(123 as any)).toThrowError(AppError);

    try {
      parseAndValidateNewDueDate("2025-01-01T00:00:00.000Z");
    } catch (e) {
      const err = e as AppError;
      expect(err.statusCode).toBe(400);
      expect(err.message).toMatch(/future/);
    }
  });

  it("rejects postpone on ARCHIVED task with 409", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    expect(() => applyPostpone("ARCHIVED", 0, "2026-01-02T00:00:00.000Z")).toThrowError(AppError);
    try {
      applyPostpone("ARCHIVED", 0, "2026-01-02T00:00:00.000Z");
    } catch (e) {
      const err = e as AppError;
      expect(err.statusCode).toBe(409);
    }
  });

  it("rejects postpone when transition to POSTPONED is illegal", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    expect(() => applyPostpone("COMPLETED", 0, "2026-01-02T00:00:00.000Z")).toThrowError(AppError);
    try {
      applyPostpone("COMPLETED", 0, "2026-01-02T00:00:00.000Z");
    } catch (e) {
      const err = e as AppError;
      expect(err.statusCode).toBe(409);
      expect(err.message).toMatch(/Invalid status transition/);
    }
  });
});

describe("task validation", () => {
  it("validates title required and max length 120", () => {
    expect(validateTitle("  Buy milk  ")).toBe("Buy milk");
    expect(() => validateTitle("")).toThrowError(AppError);
    expect(() => validateTitle("   ")).toThrowError(AppError);
    expect(() => validateTitle(123 as any)).toThrowError(AppError);
    expect(() => validateTitle("a".repeat(121))).toThrowError(AppError);
    expect(validateTitle("a".repeat(120))).toBe("a".repeat(120));

    try {
      validateTitle("a".repeat(121));
    } catch (e) {
      const err = e as AppError;
      expect(err.statusCode).toBe(400);
    }
  });

  it("validates notes and dueDate inputs", () => {
    expect(validateOptionalNotes(undefined)).toBeUndefined();
    expect(validateOptionalNotes(null)).toBeNull();
    expect(validateOptionalNotes("note")).toBe("note");
    expect(() => validateOptionalNotes(42 as any)).toThrowError(AppError);

    expect(validateOptionalDueDate(undefined)).toBeUndefined();
    expect(validateOptionalDueDate(null)).toBeNull();
    expect(validateOptionalDueDate("2026-02-01T00:00:00.000Z")?.toISOString()).toBe(
      "2026-02-01T00:00:00.000Z"
    );
    expect(() => validateOptionalDueDate("bad-date")).toThrowError(AppError);
    expect(() => validateOptionalDueDate(123 as any)).toThrowError(AppError);
  });

  it("validates enums for priority and status", () => {
    expect(validatePriority("LOW")).toBe("LOW");
    expect(validatePriority("MEDIUM")).toBe("MEDIUM");
    expect(validatePriority("HIGH")).toBe("HIGH");
    expect(() => validatePriority("URGENT")).toThrowError(AppError);

    expect(validateStatus("PENDING")).toBe("PENDING");
    expect(validateStatus("POSTPONED")).toBe("POSTPONED");
    expect(validateStatus("COMPLETED")).toBe("COMPLETED");
    expect(validateStatus("ARCHIVED")).toBe("ARCHIVED");
    expect(() => validateStatus("DONE")).toThrowError(AppError);

    expect(validateOptionalPriority(undefined)).toBeUndefined();
    expect(validateOptionalStatus(undefined)).toBeUndefined();
  });
});
