"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { ownerAdminId } from "@/lib/admin-scope";
import { flowNoteLimit, flowUploadLimit, normalizeFlowNote, parseDeadline } from "@/lib/flow-project";
import { prepareFlowPhoto, removeFlowObjects, storeFlowPhoto } from "@/lib/flow-photos";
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
    case "note": {
      const body = normalizeFlowNote(field(form, "body"));
      if (!body) return { error: "invalidNote" } as const;
      const id = field(form, "noteId");
      if (id) {
        const updated = await prisma.flowNote.updateMany({ where: { id, goal }, data: { body } });
        if (!updated.count) return changed;
      } else {
        await prisma.flowNote.create({ data: { body, goal: { connect: goal } } });
      }
      break;
    }
    case "removeNote": {
      const removed = await prisma.flowNote.deleteMany({ where: { id: field(form, "noteId"), goal } });
      if (!removed.count) return changed;
      break;
    }
    case "upload": {
      const file = form.get("file");
      const invalidFile = { error: "invalidFile" } as const;
      if (!(file instanceof File) || !file.size || file.size > flowUploadLimit) return invalidFile;
      if (!(await prisma.flowGoal.findFirst({ where: goal, select: { id: true } }))) return changed;

      if (/\.(txt|md)$/i.test(file.name)) {
        if (file.size > flowNoteLimit * 4) return invalidFile;
        const body = await file.arrayBuffer()
          .then((bytes) => normalizeFlowNote(new TextDecoder("utf-8", { fatal: true }).decode(bytes)))
          .catch(() => null);
        if (!body) return invalidFile;
        await prisma.flowNote.create({ data: { body, goal: { connect: goal } } });
      } else {
        const images = await prepareFlowPhoto(file).catch(() => null);
        if (!images) return invalidFile;
        const stored = await storeFlowPhoto(images);
        try {
          await prisma.flowPhoto.create({
            data: { ...stored, filename: file.name.slice(0, 255), goal: { connect: goal } },
            select: { id: true },
          });
        } catch (error) {
          await removeFlowObjects([stored]);
          throw error;
        }
      }
      // The client refreshes once after the whole batch, including partial successes.
      return { createdId } as const;
    }
    case "removePhoto":
    case "removeGoal":
    case "removeProject": {
      const photo = { id: field(form, "photoId"), goal };
      const [objects, removed] = await prisma.$transaction([
        prisma.flowPhoto.findMany({
          where: op === "removeProject" ? { goal: { project } } : op === "removeGoal" ? { goal } : photo,
          select: { r2Key: true, thumbnailR2Key: true },
        }),
        op === "removeProject"
          ? prisma.flowProject.deleteMany({ where: project })
          : op === "removeGoal"
            ? prisma.flowGoal.deleteMany({ where: goal })
            : prisma.flowPhoto.deleteMany({ where: photo }),
      ]);
      if (!removed.count) return changed;
      await removeFlowObjects(objects);
      break;
    }
    default:
      return invalid;
  }

  revalidatePath("/admin/flows");
  return { createdId } as const;
}
