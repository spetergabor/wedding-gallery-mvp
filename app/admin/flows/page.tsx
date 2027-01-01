import { WorkspaceStatusBanner } from "@/components/admin-shell";
import { requireAdmin } from "@/lib/auth";
import { adminOwnedWhere, ownerAdminId } from "@/lib/admin-scope";
import { ADMIN_SHELL_COPY, getAdminLanguage } from "@/lib/admin-language";
import { APP_TIME_ZONE } from "@/lib/date-format";
import { flowOverview } from "@/lib/flow-project";
import { prisma } from "@/lib/prisma";
import { FlowBoard } from "./flow-board";

type FlowParams = { project?: string | string[]; goal?: string | string[] };

export default async function FlowsPage({ searchParams }: { searchParams: Promise<FlowParams> }) {
  const [admin, language, params] = await Promise.all([requireAdmin(), getAdminLanguage(), searchParams]);
  const projectId = typeof params.project === "string" ? params.project : "";
  const scope = adminOwnedWhere(admin);
  const goalOrder = [{ dueDate: "asc" }, { createdAt: "asc" }, { id: "asc" }] as const;
  const [projects, current] = await Promise.all([
    prisma.flowProject.findMany({
      where: scope,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        goals: {
          orderBy: [...goalOrder],
          select: { id: true, title: true, dueDate: true, phase: true, tasks: { select: { done: true } } },
        },
      },
    }),
    projectId
      ? prisma.flowProject.findFirst({
          where: { ...scope, id: projectId },
          select: {
            id: true,
            title: true,
            goals: {
              orderBy: [...goalOrder],
              select: {
                id: true,
                title: true,
                dueDate: true,
                phase: true,
                tasks: {
                  orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
                  select: { id: true, title: true, done: true },
                },
                notes: {
                  orderBy: [{ createdAt: "desc" }, { id: "asc" }],
                  select: { id: true, body: true },
                },
                photos: {
                  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                  select: { id: true, filename: true },
                },
              },
            },
          },
        })
      : null,
  ]);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: APP_TIME_ZONE }).format(new Date());
  return (
    <FlowBoard
      key={ownerAdminId(admin) + (current ? "-board" : "-home")}
      workspace={ownerAdminId(admin)}
      workspaceBanner={<WorkspaceStatusBanner admin={admin} copy={ADMIN_SHELL_COPY[language]} />}
      language={language}
      today={today}
      {...flowOverview(projects, !current)}
      initialGoalId={current?.goals.find((goal) => goal.id === params.goal)?.id ?? ""}
      project={current && {
        ...current,
        goals: current.goals.map((goal) => ({ ...goal, dueDate: goal.dueDate.toISOString().slice(0, 10) })),
      }}
    />
  );
}
