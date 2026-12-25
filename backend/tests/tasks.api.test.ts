import { beforeEach, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { app } from "../src/app";

const prisma = new PrismaClient();

async function resetDb() {
  await prisma.task.deleteMany();
}

async function createTask(overrides: Record<string, unknown> = {}) {
  const res = await request(app)
    .post("/api/tasks")
    .send({ title: "Test task", ...overrides });
  return res;
}

function futureDate(daysAhead = 1) {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

function pastDate() {
  return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

describe("POST /api/tasks", () => {
  it("creates a task with defaults", async () => {
    const res = await createTask({ title: "  Buy milk  ", notes: "2L" });
    expect(res.status).toBe(201);
    expect(res.body.title).toBe("Buy milk");
    expect(res.body.notes).toBe("2L");
    expect(res.body.priority).toBe("MEDIUM");
    expect(res.body.status).toBe("PENDING");
    expect(res.body.postponeCount).toBe(0);
    expect(res.body.deletedAt).toBeNull();
    expect(res.body.id).toBeTruthy();
  });

  it("rejects invalid input with 400 and error payload", async () => {
    const cases = [
      {},
      { title: "" },
      { title: "   " },
      { title: "a".repeat(121) },
      { title: "ok", priority: "URGENT" },
      { title: "ok", status: "DONE" },
      { title: "ok", dueDate: "not-a-date" },
      { title: "ok", notes: 123 },
    ];

    for (const body of cases) {
      const res = await request(app).post("/api/tasks").send(body);
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("error");
      expect(typeof res.body.error).toBe("string");
      expect(Object.keys(res.body)).toEqual(["error"]);
    }
  });
});

describe("GET /api/tasks", () => {
  it("lists tasks and filters by status and priority", async () => {
    const t1 = await createTask({ title: "t1", priority: "LOW" });
    const t2 = await createTask({ title: "t2", priority: "HIGH" });
    const t3 = await createTask({ title: "t3", priority: "HIGH" });
    expect(t1.status).toBe(201);
    expect(t2.status).toBe(201);
    expect(t3.status).toBe(201);

    // move t3 to COMPLETED
    const completed = await request(app)
      .patch(`/api/tasks/${t3.body.id}`)
      .send({ status: "COMPLETED" });
    expect(completed.status).toBe(200);

    const all = await request(app).get("/api/tasks");
    expect(all.status).toBe(200);
    expect(all.body).toHaveLength(3);

    const highOnly = await request(app).get("/api/tasks?priority=HIGH");
    expect(highOnly.status).toBe(200);
    expect(highOnly.body).toHaveLength(2);
    expect(highOnly.body.every((t: any) => t.priority === "HIGH")).toBe(true);

    const completedOnly = await request(app).get("/api/tasks?status=COMPLETED");
    expect(completedOnly.status).toBe(200);
    expect(completedOnly.body).toHaveLength(1);
    expect(completedOnly.body[0].id).toBe(t3.body.id);

    const combined = await request(app).get("/api/tasks?status=PENDING&priority=HIGH");
    expect(combined.status).toBe(200);
    expect(combined.body).toHaveLength(1);
    expect(combined.body[0].id).toBe(t2.body.id);
  });

  it("excludes soft-deleted tasks from list", async () => {
    const t1 = await createTask({ title: "keep" });
    const t2 = await createTask({ title: "delete me" });

    const del = await request(app).delete(`/api/tasks/${t2.body.id}`);
    expect(del.status).toBe(200);
    expect(del.body.deletedAt).not.toBeNull();

    const list = await request(app).get("/api/tasks");
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].id).toBe(t1.body.id);
  });

  it("rejects invalid filter values with 400 error payload", async () => {
    const badStatus = await request(app).get("/api/tasks?status=BAD");
    expect(badStatus.status).toBe(400);
    expect(badStatus.body).toEqual({ error: "Invalid status" });

    const badPriority = await request(app).get("/api/tasks?priority=BAD");
    expect(badPriority.status).toBe(400);
    expect(badPriority.body).toEqual({ error: "Invalid priority" });
  });
});

describe("GET /api/tasks/:id and 404s", () => {
  it("returns 404 for missing task with error payload", async () => {
    const res = await request(app).get("/api/tasks/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Task not found" });
  });

  it("returns 404 for soft-deleted task on get/patch/postpone/delete", async () => {
    const created = await createTask({ title: "to delete" });
    const id = created.body.id;
    await request(app).delete(`/api/tasks/${id}`);

    const getRes = await request(app).get(`/api/tasks/${id}`);
    expect(getRes.status).toBe(404);
    expect(getRes.body).toEqual({ error: "Task not found" });

    const patchRes = await request(app).patch(`/api/tasks/${id}`).send({ title: "x" });
    expect(patchRes.status).toBe(404);
    expect(patchRes.body).toEqual({ error: "Task not found" });

    const postponeRes = await request(app)
      .post(`/api/tasks/${id}/postpone`)
      .send({ newDueDate: futureDate() });
    expect(postponeRes.status).toBe(404);
    expect(postponeRes.body).toEqual({ error: "Task not found" });

    const deleteRes = await request(app).delete(`/api/tasks/${id}`);
    expect(deleteRes.status).toBe(404);
    expect(deleteRes.body).toEqual({ error: "Task not found" });
  });
});
describe("PATCH /api/tasks/:id transitions and edits", () => {
  it("allows legal transitions and field edits", async () => {
    const created = await createTask({ title: "orig" });
    const id = created.body.id;

    const edited = await request(app)
      .patch(`/api/tasks/${id}`)
      .send({ title: "renamed", notes: "n", priority: "HIGH", dueDate: futureDate(2) });
    expect(edited.status).toBe(200);
    expect(edited.body.title).toBe("renamed");
    expect(edited.body.notes).toBe("n");
    expect(edited.body.priority).toBe("HIGH");
    expect(new Date(edited.body.dueDate).getTime()).toBeGreaterThan(Date.now());

    const toCompleted = await request(app).patch(`/api/tasks/${id}`).send({ status: "COMPLETED" });
    expect(toCompleted.status).toBe(200);
    expect(toCompleted.body.status).toBe("COMPLETED");

    const reopen = await request(app).patch(`/api/tasks/${id}`).send({ status: "PENDING" });
    expect(reopen.status).toBe(200);
    expect(reopen.body.status).toBe("PENDING");

    const toPostponed = await request(app).patch(`/api/tasks/${id}`).send({ status: "POSTPONED" });
    expect(toPostponed.status).toBe(200);
    expect(toPostponed.body.status).toBe("POSTPONED");

    const backToPending = await request(app).patch(`/api/tasks/${id}`).send({ status: "PENDING" });
    expect(backToPending.status).toBe(200);

    const toArchived = await request(app).patch(`/api/tasks/${id}`).send({ status: "ARCHIVED" });
    expect(toArchived.status).toBe(200);
    expect(toArchived.body.status).toBe("ARCHIVED");
  });

  it("rejects illegal transitions with 409 and consistent error payload", async () => {
    const created = await createTask({ title: "t" });
    const id = created.body.id;

    // Move to COMPLETED first
    await request(app).patch(`/api/tasks/${id}`).send({ status: "COMPLETED" });

    const illegal = await request(app).patch(`/api/tasks/${id}`).send({ status: "POSTPONED" });
    expect(illegal.status).toBe(409);
    expect(illegal.body).toEqual({ error: "Invalid status transition: COMPLETED -> POSTPONED" });
  });

  it("rejects edits and transitions on ARCHIVED tasks with 409", async () => {
    const created = await createTask({ title: "t" });
    const id = created.body.id;
    await request(app).patch(`/api/tasks/${id}`).send({ status: "ARCHIVED" });

    const editAttempt = await request(app).patch(`/api/tasks/${id}`).send({ title: "new" });
    expect(editAttempt.status).toBe(409);
    expect(editAttempt.body).toEqual({ error: "Archived tasks cannot be edited" });

    const transitionAttempt = await request(app).patch(`/api/tasks/${id}`).send({ status: "PENDING" });
    expect(transitionAttempt.status).toBe(409);
    expect(transitionAttempt.body).toEqual({ error: "Archived tasks cannot be edited" });
  });

  it("rejects invalid patch input with 400", async () => {
    const created = await createTask({ title: "t" });
    const id = created.body.id;

    const badTitle = await request(app).patch(`/api/tasks/${id}`).send({ title: "" });
    expect(badTitle.status).toBe(400);
    expect(badTitle.body).toHaveProperty("error");

    const badStatus = await request(app).patch(`/api/tasks/${id}`).send({ status: "NOPE" });
    expect(badStatus.status).toBe(400);
    expect(badStatus.body).toEqual({ error: "Invalid status" });

    const badPriority = await request(app).patch(`/api/tasks/${id}`).send({ priority: "NOPE" });
    expect(badPriority.status).toBe(400);
    expect(badPriority.body).toEqual({ error: "Invalid priority" });

    const badDue = await request(app).patch(`/api/tasks/${id}`).send({ dueDate: "nope" });
    expect(badDue.status).toBe(400);
    expect(badDue.body).toEqual({ error: "dueDate must be a valid ISO date string" });
  });
});
describe("POST /api/tasks/:id/postpone", () => {
  it("postpones a task with future due date, updates fields, and increments count", async () => {
    const created = await createTask({ title: "pp" });
    const id = created.body.id;
    const newDue = futureDate(3);

    const res = await request(app).post(`/api/tasks/${id}/postpone`).send({ newDueDate: newDue });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("POSTPONED");
    expect(res.body.postponeCount).toBe(1);
    expect(new Date(res.body.dueDate).toISOString()).toBe(new Date(newDue).toISOString());

    const newDue2 = futureDate(5);
    const res2 = await request(app).post(`/api/tasks/${id}/postpone`).send({ newDueDate: newDue2 });
    expect(res2.status).toBe(200);
    expect(res2.body.postponeCount).toBe(2);
    expect(res2.body.status).toBe("POSTPONED");
    expect(new Date(res2.body.dueDate).toISOString()).toBe(new Date(newDue2).toISOString());
  });

  it("rejects postpone with missing/invalid/past date with 400 and error payload", async () => {
    const created = await createTask({ title: "pp" });
    const id = created.body.id;

    const missing = await request(app).post(`/api/tasks/${id}/postpone`).send({});
    expect(missing.status).toBe(400);
    expect(missing.body).toEqual({ error: "newDueDate must be a valid ISO date string" });

    const invalid = await request(app).post(`/api/tasks/${id}/postpone`).send({ newDueDate: "nope" });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ error: "newDueDate must be a valid ISO date string" });

    const past = await request(app).post(`/api/tasks/${id}/postpone`).send({ newDueDate: pastDate() });
    expect(past.status).toBe(400);
    expect(past.body).toEqual({ error: "newDueDate must be strictly in the future" });
  });

  it("rejects postpone on ARCHIVED task with 409", async () => {
    const created = await createTask({ title: "pp" });
    const id = created.body.id;
    await request(app).patch(`/api/tasks/${id}`).send({ status: "ARCHIVED" });

    const res = await request(app).post(`/api/tasks/${id}/postpone`).send({ newDueDate: futureDate(2) });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Archived tasks cannot transition to another status" });
  });

  it("rejects postpone when current status cannot transition to POSTPONED (COMPLETED) with 409", async () => {
    const created = await createTask({ title: "pp" });
    const id = created.body.id;
    await request(app).patch(`/api/tasks/${id}`).send({ status: "COMPLETED" });

    const res = await request(app).post(`/api/tasks/${id}/postpone`).send({ newDueDate: futureDate(2) });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Invalid status transition: COMPLETED -> POSTPONED" });
  });
});

describe("DELETE /api/tasks/:id", () => {
  it("soft-deletes a task and does not hard-delete the row", async () => {
    const created = await createTask({ title: "del" });
    const id = created.body.id;

    const res = await request(app).delete(`/api/tasks/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
    expect(res.body.deletedAt).not.toBeNull();

    const inDb = await prisma.task.findUnique({ where: { id } });
    expect(inDb).not.toBeNull();
    expect(inDb?.deletedAt).not.toBeNull();
  });
});

describe("Error payload consistency", () => {
  it("returns {error: ...} for invalid JSON body", async () => {
    const res = await request(app)
      .post("/api/tasks")
      .set("Content-Type", "application/json")
      .send("{ invalid json");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid JSON body" });
  });

  it("returns {error: ...} on 404 and 409 cases", async () => {
    const missing = await request(app).get("/api/tasks/nope");
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "Task not found" });

    const created = await createTask({ title: "t" });
    await request(app).patch(`/api/tasks/${created.body.id}`).send({ status: "ARCHIVED" });
    const conflict = await request(app).patch(`/api/tasks/${created.body.id}`).send({ title: "x" });
    expect(conflict.status).toBe(409);
    expect(conflict.body).toEqual({ error: "Archived tasks cannot be edited" });
  });
});
  it("covers remaining legal transitions to terminal/complete states", async () => {
    // POSTPONED -> COMPLETED
    const t1 = await createTask({ title: "p2c" });
    await request(app).post(`/api/tasks/${t1.body.id}/postpone`).send({ newDueDate: futureDate(2) });
    const p2c = await request(app).patch(`/api/tasks/${t1.body.id}`).send({ status: "COMPLETED" });
    expect(p2c.status).toBe(200);
    expect(p2c.body.status).toBe("COMPLETED");

    // POSTPONED -> ARCHIVED
    const t2 = await createTask({ title: "p2a" });
    await request(app).post(`/api/tasks/${t2.body.id}/postpone`).send({ newDueDate: futureDate(2) });
    const p2a = await request(app).patch(`/api/tasks/${t2.body.id}`).send({ status: "ARCHIVED" });
    expect(p2a.status).toBe(200);
    expect(p2a.body.status).toBe("ARCHIVED");

    // COMPLETED -> ARCHIVED
    const t3 = await createTask({ title: "c2a" });
    await request(app).patch(`/api/tasks/${t3.body.id}`).send({ status: "COMPLETED" });
    const c2a = await request(app).patch(`/api/tasks/${t3.body.id}`).send({ status: "ARCHIVED" });
    expect(c2a.status).toBe(200);
    expect(c2a.body.status).toBe("ARCHIVED");
  });
