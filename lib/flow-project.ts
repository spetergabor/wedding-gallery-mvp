export type FlowTask = { id: string; title: string; done: boolean };
export type FlowGoal = { id: string; title: string; dueDate: string; phase: number; tasks: FlowTask[] };
export type FlowProject = { id: string; title: string; goals: FlowGoal[] };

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

// Goals are evenly spaced and ordered by deadline. Interpolate within each gap.
export function todayPosition(goals: Pick<FlowGoal, "dueDate">[], today: string) {
  const next = goals.findIndex((goal) => goal.dueDate >= today);
  if (next === -1) return 1;
  if (goals[next].dueDate === today) {
    let end = next + 1;
    while (goals[end]?.dueDate === today) end++;
    return (next + end) / (2 * goals.length);
  }
  if (next === 0) return 0;
  const start = Date.parse(goals[next - 1].dueDate);
  const fraction = (Date.parse(today) - start) / (Date.parse(goals[next].dueDate) - start);
  return (next - 0.5 + fraction) / goals.length;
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
