"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { ownerAdminId } from "@/lib/admin-scope";
import { parseDeadline } from "@/lib/flow-project";
import { prisma } from "@/lib/prisma";

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveFlow(form: FormData) {
  const admin = await requireAdmin();
  const adminId = ownerAdminId(admin);
  if (form.get("workspace") !== adminId) return { error: "changed" } as const;

  const projectId = field(form, "projectId");
  const goalId = field(form, "goalId");
  const taskId = field(form, "taskId");
  const project = { id: projectId, adminId };
  const goal = { id: goalId, project };
  const task = { id: taskId, goal };
  const title = field(form, "title");
  const invalid = { error: "invalid" } as const;
  const changed = { error: "changed" } as const;
  const op = field(form, "op");
  let createdId: string | undefined;

  switch (op) {
    case "project":
      if (!title || title.length > 100) return invalid;
      if (projectId) {
        const updated = await prisma.flowProject.updateMany({ where: project, data: { title } });
        if (!updated.count) return changed;
      } else {
        const created = await prisma.flowProject.create({ data: { adminId, title } });
        createdId = created.id;
      }
      break;
    case "goal": {
      const dueDate = parseDeadline(field(form, "date"));
      const phase = field(form, "phase");
      if (!dueDate || !/^[0-3]$/.test(phase) || !title || title.length > 80) return invalid;
      const data = { title, dueDate, phase: Number(phase) };
      if (goalId) {
        const updated = await prisma.flowGoal.updateMany({ where: goal, data });
        if (!updated.count) return changed;
      } else {
        const names = field(form, "tasks")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        if (!names.length || names.length > 100 || names.some((name) => name.length > 180)) return invalid;
        const created = await prisma.flowGoal.create({
          data: {
            ...data,
            project: { connect: project },
            tasks: { create: names.map((name, sortOrder) => ({ title: name, sortOrder })) },
          },
        });
        createdId = created.id;
      }
      break;
    }
    case "reschedule": {
      const dueDate = parseDeadline(field(form, "date"));
      const previous = parseDeadline(field(form, "previous"));
      if (!goalId || !dueDate || !previous) return invalid;
      const updated = await prisma.flowGoal.updateMany({ where: { ...goal, dueDate: previous }, data: { dueDate } });
      if (!updated.count) return changed;
      break;
    }
    case "task":
      if (!title || title.length > 180) return invalid;
      if (taskId) {
        const updated = await prisma.flowTask.updateMany({ where: task, data: { title } });
        if (!updated.count) return changed;
      } else {
        const last = await prisma.flowTask.aggregate({ where: { goal }, _max: { sortOrder: true } });
        await prisma.flowTask.create({
          data: { title, sortOrder: (last._max.sortOrder ?? -1) + 1, goal: { connect: goal } },
        });
      }
      break;
    case "toggle": {
      const done = form.get("done");
      if (done !== "true" && done !== "false") return invalid;
      const updated = await prisma.flowTask.updateMany({ where: task, data: { done: done === "true" } });
      if (!updated.count) return changed;
      break;
    }
    case "removeTask": {
      const removed = await prisma.flowTask.deleteMany({ where: task });
      if (!removed.count) return changed;
      break;
    }
    case "removeGoal": {
      const removed = await prisma.flowGoal.deleteMany({ where: goal });
      if (!removed.count) return changed;
      break;
    }
    case "removeProject": {
      const removed = await prisma.flowProject.deleteMany({ where: project });
      if (!removed.count) return changed;
      break;
    }
    default:
      return invalid;
  }

  revalidatePath("/admin/flows");
  return { createdId } as const;
}
