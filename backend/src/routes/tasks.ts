import { NextFunction, Request, Response, Router } from "express";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  AppError,
  Priority,
  TaskStatus,
  applyPostpone,
  assertNotArchivedForEdit,
  assertStatusTransition,
} from "../services/TaskStateMachine";
import {
  validateOptionalDueDate,
  validateOptionalNotes,
  validateOptionalPriority,
  validateOptionalStatus,
  validatePriority,
  validateStatus,
  validateTitle,
} from "../services/taskValidation";

const prisma = new PrismaClient();

export const tasksRouter = Router();

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function asyncHandler(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}

async function findActiveTask(id: string) {
  const task = await prisma.task.findFirst({ where: { id, deletedAt: null } });
  if (!task) {
    throw new AppError(404, "Task not found");
  }
  return task;
}

tasksRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const title = validateTitle(body.title);
    const notes = validateOptionalNotes(body.notes);
    const dueDate = validateOptionalDueDate(body.dueDate);
    const priority: Priority = body.priority === undefined ? "MEDIUM" : validatePriority(body.priority);
    const status: TaskStatus = body.status === undefined ? "PENDING" : validateStatus(body.status);

    const task = await prisma.task.create({
      data: { title, notes, dueDate, priority, status },
    });
    res.status(201).json(task);
  })
);

tasksRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const status = validateOptionalStatus(req.query.status);
    const priority = validateOptionalPriority(req.query.priority);

    const tasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
      },
      orderBy: { createdAt: "asc" },
    });
    res.status(200).json(tasks);
  })
);

tasksRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const task = await findActiveTask(req.params.id);
    res.status(200).json(task);
  })
);

tasksRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const task = await findActiveTask(req.params.id);
    assertNotArchivedForEdit(task.status);

    const body = req.body ?? {};
    const data: Prisma.TaskUpdateInput = {};

    if (body.title !== undefined) {
      data.title = validateTitle(body.title);
    }
    if (body.notes !== undefined) {
      data.notes = validateOptionalNotes(body.notes);
    }
    if (body.dueDate !== undefined) {
      data.dueDate = validateOptionalDueDate(body.dueDate);
    }
    if (body.priority !== undefined) {
      data.priority = validateOptionalPriority(body.priority);
    }
    if (body.status !== undefined) {
      const nextStatus = validateStatus(body.status);
      assertStatusTransition(task.status, nextStatus);
      data.status = nextStatus;
    }

    const updated = await prisma.task.update({ where: { id: task.id }, data });
    res.status(200).json(updated);
  })
);

tasksRouter.post(
  "/:id/postpone",
  asyncHandler(async (req, res) => {
    const task = await findActiveTask(req.params.id);
    const result = applyPostpone(task.status, task.postponeCount, req.body?.newDueDate);

    const updated = await prisma.task.update({
      where: { id: task.id },
      data: {
        status: result.status,
        dueDate: result.dueDate,
        postponeCount: result.postponeCount,
      },
    });
    res.status(200).json(updated);
  })
);

tasksRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const task = await findActiveTask(req.params.id);
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { deletedAt: new Date() },
    });
    res.status(200).json(updated);
  })
);
