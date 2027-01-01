import { WorkspaceStatusBanner } from "@/components/admin-shell";
import { requireAdmin } from "@/lib/auth";
import { adminOwnedWhere, ownerAdminId } from "@/lib/admin-scope";
import { ADMIN_SHELL_COPY, getAdminLanguage } from "@/lib/admin-language";
import { APP_TIME_ZONE } from "@/lib/date-format";
import { prisma } from "@/lib/prisma";
import { FlowBoard } from "./flow-board";

export default async function FlowsPage() {
  const [admin, language] = await Promise.all([requireAdmin(), getAdminLanguage()]);
  const projects = await prisma.flowProject.findMany({
    where: adminOwnedWhere(admin),
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      goals: {
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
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
  });
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: APP_TIME_ZONE }).format(new Date());
  return (
    <FlowBoard
      key={ownerAdminId(admin)}
      workspace={ownerAdminId(admin)}
      workspaceBanner={<WorkspaceStatusBanner admin={admin} copy={ADMIN_SHELL_COPY[language]} />}
      language={language}
      today={today}
      projects={projects.map((project) => ({
        ...project,
        goals: project.goals.map((goal) => ({ ...goal, dueDate: goal.dueDate.toISOString().slice(0, 10) })),
      }))}
    />
  );
}
