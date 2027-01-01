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

export function goalComplete(goal: Pick<FlowGoal, "tasks">) {
  return goal.tasks.length > 0 && goal.tasks.every((task) => task.done);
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

// The server orders deadlines by date. Use UTC days so DST never distorts the scale.
export function timelineLayout(goals: Pick<FlowGoal, "dueDate">[], today: string) {
  const first = Date.parse(goals[0]?.dueDate ?? today);
  const days = goals.map((g) => (Date.parse(g.dueDate) - first) / 86_400_000);
  const span = days[days.length - 1] ?? 0;
  const position = (day: number) => (span ? day / span : 0.5);
  const current = (Date.parse(today) - first) / 86_400_000;

  // Captions alternate sides. Widen the whole scale if two labels on the same
  // side are close, and stack coincident deadlines without shifting their date.
  let sameSideGap = Infinity;
  let extraRows = 0;
  let repeat = 0;
  const slots = days.map((day, i) => {
    repeat = days[i - 1] === day ? repeat + 1 : 0;
    const row = Math.floor(repeat / 2);
    extraRows = Math.max(extraRows, row);
    if (i >= 2 && days[i - 2] !== day) sameSideGap = Math.min(sameSideGap, day - days[i - 2]);
    return { position: position(day), shared: repeat > 0 || days[i + 1] === day, row };
  });

  const dayWidth = Math.max(48, 132 / sameSideGap);
  return {
    slots,
    extraRows,
    spanWidth: span * dayWidth,
    captionWidth: Math.min(244, dayWidth * sameSideGap - 12),
    sharedToday: slots.some((slot, i) => slot.shared && days[i] === current),
    today: current < 0 ? 0 : current > span ? 1 : position(current),
    edge: current < 0 ? "start" : current > span ? "end" : undefined,
  };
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
