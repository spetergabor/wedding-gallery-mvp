export type FlowTask = { id: string; title: string; done: boolean };
export type FlowNote = { id: string; body: string };
export type FlowPhoto = { id: string; filename: string };
export type FlowGoal = {
  id: string;
  title: string;
  dueDate: string;
  phase: number;
  tasks: FlowTask[];
  notes: FlowNote[];
  photos: FlowPhoto[];
};
export type FlowProject = { id: string; title: string; goals: FlowGoal[] };

export const flowNoteLimit = 10000;
export const flowUploadLimit = 4_000_000;
export const flowImageEdge = 2048;

export function normalizeFlowNote(value: string) {
  const body = value.trim().replace(/\r\n?/g, "\n");
  return body && body.length <= flowNoteLimit && !body.includes("\0") ? body : null;
}

type GoalProgress = { tasks: Pick<FlowTask, "done">[] };
type SummaryGoal = GoalProgress & Pick<FlowGoal, "title" | "phase"> & { dueDate: Date };
type ProjectLabel = Pick<FlowProject, "id" | "title">;

export function goalComplete(goal: GoalProgress) {
  return goal.tasks.length > 0 && goal.tasks.every((task) => task.done);
}

// Both queries use deadline order, so this is also the first goal the board opens.
export function projectSummary(project: ProjectLabel & { goals: SummaryGoal[] }) {
  const { id, title, goals } = project;
  const next = goals.find((goal) => !goalComplete(goal));
  return {
    id,
    title,
    completed: goals.filter(goalComplete).length,
    total: goals.length,
    next: next ? { title: next.title, phase: next.phase, dueDate: next.dueDate.toISOString().slice(0, 10) } : null,
  };
}

type OverviewProject = ProjectLabel & { goals: (SummaryGoal & { id: string })[] };

export function flowOverview(projects: OverviewProject[], includeTimeline: boolean) {
  const summaries = projects.map((project, index) => {
    // Projects arrive newest first. Assign hues from the oldest so adding a
    // project keeps the existing colours, without cycling a fixed palette.
    const hue = (215 + (projects.length - 1 - index) * 137.508) % 360;
    return { ...projectSummary(project), color: `hsl(${hue.toFixed(2)} 82% 74%)` };
  });
  const overviewGoals = includeTimeline
    ? projects
        .flatMap(({ goals }, index) =>
          goals.map((goal) => ({
            id: goal.id,
            title: goal.title,
            dueDate: goal.dueDate.toISOString().slice(0, 10),
            done: goalComplete(goal),
            project: summaries[index],
          })),
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    : [];
  return { projects: summaries, overviewGoals };
}

export type FlowOverview = ReturnType<typeof flowOverview>;

export function filterOverviewGoals(
  goals: FlowOverview["overviewGoals"],
  hiddenProjects: ReadonlySet<string>,
  showCompleted: boolean,
) {
  // Keep the project selection independent of whether any of its goals are still open.
  const selected = hiddenProjects.size ? goals.filter((g) => !hiddenProjects.has(g.project.id)) : goals;
  return {
    allProjectsSelected: selected.length === goals.length,
    hasSelectedProjects: selected.length > 0,
    visibleGoals: showCompleted ? selected : selected.filter((g) => !g.done),
  };
}

// Deadlines are calendar dates. Keep them independent of the viewer's time zone.
export function parseDeadline(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function shiftDeadline(day: string, days: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  if (date.getUTCFullYear() < 1000) return "1000-01-01";
  if (date.getUTCFullYear() > 9999) return "9999-12-31";
  return date.toISOString().slice(0, 10);
}

export type TimelineZoom = number | "fit";
const zoomSteps = [0.01, 0.02, 0.03, 0.05, 0.1, 0.15, 0.2, 0.25, 1 / 3, 0.5, 2 / 3, 0.8, 1, 1.25, 1.5, 2, 3, 4];

// The server orders deadlines by date. Use UTC days so DST never distorts the scale.
export function timelineLayout(goals: Pick<FlowGoal, "dueDate">[], today: string, viewport = 0, zoom: TimelineZoom = 1) {
  const first = Date.parse(goals[0]?.dueDate ?? today);
  const days = goals.map((g) => (Date.parse(g.dueDate) - first) / 86_400_000);
  const span = days[days.length - 1] ?? 0;
  const position = (day: number) => (span ? day / span : 0.5);
  const current = (Date.parse(today) - first) / 86_400_000;

  // Keep the original day spacing at 100%. Reserve the same space at both
  // ends at every zoom level so the first and last captions stay visible.
  let sameSideGap = Infinity;
  for (let i = 2; i < days.length; i++) {
    const gap = days[i] - days[i - 2];
    if (gap > 0) sameSideGap = Math.min(sameSideGap, gap);
  }
  const dayWidth = Math.max(48, 132 / sameSideGap);
  const maxCaption = Math.min(244, dayWidth * sameSideGap - 12, viewport ? Math.max(120, viewport / 3) : 244);
  const gutter = Math.ceil(maxCaption / 2) + 20;
  const available = Math.max(0, viewport - 2 * gutter);
  const baseWidth = Math.max(span * dayWidth, available);
  const fit = span && available ? available / baseWidth : 1;
  const scale = span ? Math.max(fit, zoom === "fit" ? fit : zoom) : 1;
  const spanWidth = scale === fit && available ? available : baseWidth * scale;
  const pixelsPerDay = span ? spanWidth / span : dayWidth;
  const captionWidth = Math.max(120, Math.min(maxCaption, pixelsPerDay * sameSideGap - 12));
  const compact = (scale < 1 || zoom === "fit") && days.some((day, i) => i > 0 && (day - days[i - 1]) * pixelsPerDay < 66);

  // Stack nearby captions independently above and below the axis. Only the
  // vertical row changes, so even dense dates keep their exact position.
  const rows: number[][] = [[], []];
  let extraRows = 0;
  const slots = days.map((day, i) => {
    const ends = rows[i % 2];
    const x = day * pixelsPerDay;
    let row = ends.findIndex((end) => end <= x + 0.01);
    if (row === -1) row = ends.length;
    ends[row] = x + captionWidth + 12;
    extraRows = Math.max(extraRows, row);
    return { position: position(day), shared: days[i - 1] === day || days[i + 1] === day, row };
  });

  const smaller = zoomSteps.filter((step) => step < scale).at(-1);
  const zoomOut: TimelineZoom | null = scale === fit ? null : smaller && smaller > fit ? smaller : "fit";
  return {
    slots,
    extraRows,
    gutter,
    spanWidth,
    captionWidth,
    scale,
    compact,
    zoomOut,
    zoomIn: span ? zoomSteps.find((step) => step > scale) ?? null : null,
    sharedToday: compact || slots.some((slot, i) => slot.shared && days[i] === current),
    today: current < 0 ? 0 : current > span ? 1 : position(current),
    edge: current < 0 ? "start" : current > span ? "end" : undefined,
  };
}

// The viewport can be shorter than a stack of milestones. Keep enough room
// for each label on the track and let the viewport scroll in that case.
export function timelineHeight(
  layout: Pick<ReturnType<typeof timelineLayout>, "compact" | "extraRows">,
  overview: boolean,
  narrow: boolean,
  requested: number | null,
) {
  const rows = layout.extraRows;
  const regularStep = 136;
  // Two lines of title, date and project name need clearance from the next 44px handle.
  const denseStep = 112;
  const compactStep = narrow ? 58 : 80;
  const regularHeight = 304 + 2 * rows * regularStep;
  const denseHeight = 264 + 2 * rows * denseStep;
  const compactMin = (narrow ? 150 : 184) + 2 * rows * compactStep;
  const compactHeight = Math.max(252, compactMin + (narrow ? 0 : 12));
  const stacked = overview && (layout.compact || rows > 0);
  const automatic = stacked ? denseHeight : layout.compact ? compactHeight : regularHeight;
  const min = overview ? 216 : 184;
  const max = Math.max(960, automatic);
  const height = Math.min(max, Math.max(min, requested ?? automatic));

  const compact = !overview && (layout.compact || height < denseHeight);
  const dense = !compact && (stacked || height < regularHeight);
  const short = dense && height < denseHeight;
  const step = compact ? compactStep : dense ? denseStep : regularStep;
  const required = compact ? compactMin : short ? denseHeight - 48 : dense ? denseHeight : regularHeight;
  // Spread additional space across the stems and rows without moving dates.
  const stretch = Math.max(0, height - (compact ? compactHeight : required)) / (2 * rows + 3);
  return { height, min, max, compact, dense, short, trackHeight: Math.max(height, required), step: step + stretch, stretch };
}

export function monthGrid(month: string) {
  const first = new Date(month + "-01T00:00:00Z");
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    return day > 0 && day <= days ? month + "-" + String(day).padStart(2, "0") : null;
  });
}
