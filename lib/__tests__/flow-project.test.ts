import assert from "node:assert/strict";
import test from "node:test";
import { filterOverviewGoals, flowOverview, goalComplete, monthGrid, parseDeadline, projectSummary, shiftDeadline, timelineHeight, timelineLayout } from "../flow-project";

test("the shared timeline interleaves all milestones and keeps the project identity on shared dates", () => {
  const milestone = (id: string, day: string, done: boolean) => ({
    id, title: "Website", dueDate: new Date(day), phase: 1, tasks: [{ done }, { done: true }],
  });
  const input = [
    { id: "a", title: "Studio", goals: [milestone("a1", "2027-01-09", true), milestone("a2", "2027-04-04", false)] },
    { id: "b", title: "Portrait", goals: [milestone("b1", "2026-12-30", false), milestone("b2", "2027-01-09", true)] },
    { id: "c", title: "Empty", goals: [] },
  ];
  const { projects, overviewGoals } = flowOverview(input, true);
  assert.deepEqual(overviewGoals.map(({ id, project, dueDate, done }) => [id, project.id, dueDate, done]), [
    ["b1", "b", "2026-12-30", false],
    ["a1", "a", "2027-01-09", true],
    ["b2", "b", "2027-01-09", true],
    ["a2", "a", "2027-04-04", false],
  ]);
  assert.equal(overviewGoals[1].project.color, projects[0].color);
  assert.equal(overviewGoals[3].project.color, projects[0].color);
  assert.notEqual(overviewGoals[1].project.color, overviewGoals[2].project.color);
  assert.equal(projects[2].total, 0);
  assert.deepEqual(flowOverview(input, false), { projects, overviewGoals: [] });
  assert.deepEqual(flowOverview([], true), { projects: [], overviewGoals: [] });
});

test("hiding completed milestones keeps open and taskless goals and leaves project selection independent", () => {
  const milestone = (id: string, day: string, tasks: boolean[]) => ({
    id, title: "Website", dueDate: new Date(day), phase: 1, tasks: tasks.map((done) => ({ done })),
  });
  const { overviewGoals } = flowOverview([
    { id: "a", title: "Studio", goals: [milestone("done", "2027-01-02", [true, true])] },
    { id: "b", title: "Portrait", goals: [
      milestone("partial", "2027-01-02", [true, false]), milestone("empty", "2027-01-05", []),
    ] },
  ], true);
  const filter = (hidden: string[], showCompleted = false) =>
    filterOverviewGoals(overviewGoals, new Set(hidden), showCompleted);
  const open = filter([]);
  assert.equal(open.allProjectsSelected, true);
  assert.deepEqual(open.visibleGoals.map((g) => g.id), ["partial", "empty"]);
  assert.deepEqual(filter(["b"]), { visibleGoals: [], hasSelectedProjects: true, allProjectsSelected: false });
  assert.deepEqual(filter(["b"], true).visibleGoals.map((g) => g.id), ["done"]);
  assert.equal(filter(["a", "b"]).hasSelectedProjects, false);
  assert.deepEqual(filter([], true).visibleGoals.map((g) => g.id), ["done", "partial", "empty"]);
});

test("projects have distinct colours that stay consistent when a newer project is added", () => {
  const input = Array.from({ length: 20 }, (_, i) => ({ id: String(i), title: "Test", goals: [] }));
  const colors = flowOverview(input, true).projects.map((p) => p.color);
  assert.equal(new Set(colors).size, input.length);
  assert.deepEqual(colors.slice(1), flowOverview(input.slice(1), true).projects.map((p) => p.color));
});

test("project cards count completed milestones, show the earliest open one, and handle reopening", () => {
  const project = { id: "p", title: "Portraits" };
  const first = { title: "Location", phase: 0, dueDate: new Date("2027-01-03"), tasks: [{ done: true }] };
  const next = { title: "Website", phase: 2, dueDate: new Date("2027-02-01"), tasks: [{ done: true }, { done: false }] };
  const summary = () => projectSummary({ ...project, goals: [first, next] });
  assert.deepEqual(summary(), {
    ...project, completed: 1, total: 2, next: { title: "Website", phase: 2, dueDate: "2027-02-01" },
  });
  next.tasks[1].done = true;
  assert.deepEqual(summary(), { ...project, completed: 2, total: 2, next: null });
  first.tasks[0].done = false;
  assert.equal(summary().completed, 1);
  assert.equal(summary().next?.title, "Location");
});

test("empty projects and milestones with no tasks never count as completed", () => {
  const project = { id: "p", title: "Portraits" };
  assert.deepEqual(projectSummary({ ...project, goals: [] }), { ...project, completed: 0, total: 0, next: null });
  const empty = { title: "Print", phase: 1, dueDate: new Date("2027-02-01"), tasks: [] };
  const summary = projectSummary({ ...project, goals: [empty] });
  assert.equal(summary.completed, 0);
  assert.equal(summary.total, 1);
  assert.equal(summary.next?.title, "Print");
});

test("only the last check closes a goal, reopening a task or adding a step reopens the goal", () => {
  const goal = {
    tasks: [
      { id: "site", title: "Website", done: true },
      { id: "pixel", title: "Pixel", done: false },
    ],
  };
  assert.equal(goalComplete({ tasks: [] }), false);
  assert.equal(goalComplete(goal), false);
  goal.tasks[1].done = true;
  assert.equal(goalComplete(goal), true);
  goal.tasks[0].done = false;
  assert.equal(goalComplete(goal), false);
  goal.tasks[0].done = true;
  goal.tasks.push({ id: "test", title: "Test", done: false });
  assert.equal(goalComplete(goal), false);
});

test("date-only deadlines reject invalid days and keep the submitted day around DST", () => {
  for (const date of ["2027-02-29", "2027-04-31", "2027-13-01", "2027-01-01T10:00", ""]) {
    assert.equal(parseDeadline(date), null);
  }
  for (const date of ["2028-02-29", "2027-03-28", "2027-10-31"]) {
    assert.equal(parseDeadline(date)?.toISOString().slice(0, 10), date);
  }
});

test("timeline moves by calendar days across month, DST and year boundaries within the editor range", () => {
  assert.equal(shiftDeadline("2028-03-01", -1), "2028-02-29");
  assert.equal(shiftDeadline("2027-03-27", 2), "2027-03-29");
  assert.equal(shiftDeadline("2027-12-31", 1), "2028-01-01");
  assert.equal(shiftDeadline("1000-01-01", -4), "1000-01-01");
  assert.equal(shiftDeadline("9999-12-31", 4), "9999-12-31");
});

test("timeline distances are proportional to elapsed UTC days even across DST", () => {
  const goals = ["2027-03-26", "2027-03-28", "2027-04-03"].map((dueDate) => ({ dueDate }));
  const layout = timelineLayout(goals, "2027-03-31");
  assert.deepEqual(layout.slots.map((slot) => slot.position), [0, 0.25, 1]);
  assert.equal(layout.today, 0.625);
  assert.equal(timelineLayout(goals, "2027-03-28").today, 0.25);
  assert.equal(timelineLayout(goals, "2027-03-25").edge, "start");
  assert.equal(timelineLayout(goals, "2027-04-04").edge, "end");
});

test("same-day goals share a date position and have separate rows for additional pairs", () => {
  const day = { dueDate: "2028-02-29" };
  const layout = timelineLayout([day, day, day, day, { dueDate: "2028-03-01" }], day.dueDate);
  assert.deepEqual(layout.slots.map((slot) => slot.position), [0, 0, 0, 0, 1]);
  assert.deepEqual(layout.slots.map((slot) => slot.row), [0, 0, 1, 1, 0]);
  assert.equal(layout.sharedToday, true);
  assert.equal(layout.today, 0);
  assert.equal(layout.edge, undefined);
  assert.ok(layout.captionWidth < layout.spanWidth);
  assert.equal(timelineLayout([day, day], day.dueDate).today, 0.5);
  assert.equal(timelineLayout([day], day.dueDate).slots[0].position, 0.5);
});

test("fit shows all dates without horizontal scrolling and separates crowded labels", () => {
  const first = "2027-01-01";
  const offsets = [0, 1, 2, 2, 2, 4, 17, 91, 370];
  const goals = offsets.map((days) => ({ dueDate: shiftDeadline(first, days) }));
  for (const width of [320, 768, 1440, 1760]) {
    const layout = timelineLayout(goals, "2027-01-03", width, "fit");
    assert.equal(layout.spanWidth + 2 * layout.gutter, width);
    assert.equal(layout.zoomOut, null);
    assert.ok(layout.zoomIn && layout.zoomIn > layout.scale);
    assert.ok(layout.gutter >= layout.captionWidth / 2);
    assert.ok(layout.compact);
    assert.equal(layout.today, 2 / 370);
    const ends = new Map<number, number>();
    for (const [i, slot] of layout.slots.entries()) {
      assert.equal(slot.position, offsets[i] / 370);
      const lane = 2 * slot.row + (i % 2);
      const x = layout.spanWidth * slot.position;
      assert.ok(x >= (ends.get(lane) ?? 0));
      ends.set(lane, x + layout.captionWidth);
    }
  }
});

test("zoom steps preserve the date scale and use the viewport as the smallest width", () => {
  const goals = ["2027-01-01", "2027-01-21", "2027-03-22"].map((dueDate) => ({ dueDate }));
  const layout = (zoom: number | "fit") => timelineLayout(goals, "2027-01-11", 1200, zoom);
  const normal = layout(1);
  assert.equal(normal.spanWidth, 80 * 48);
  assert.equal(layout(2).spanWidth, normal.spanWidth * 2);
  assert.equal(layout(4).zoomIn, null);
  let step = layout(4);
  while (step.zoomOut !== null) {
    const smaller = layout(step.zoomOut);
    assert.ok(smaller.spanWidth < step.spanWidth);
    assert.equal(smaller.today, 0.125);
    assert.equal(smaller.slots[1].position, 0.25);
    step = smaller;
  }
  assert.deepEqual(step, layout("fit"));
  assert.equal(layout(0.01).spanWidth, step.spanWidth);
});

test("short projects can still be enlarged and single-date projects stay centred", () => {
  const today = "2027-06-02";
  const goals = [{ dueDate: today }, { dueDate: "2027-06-03" }];
  const normal = timelineLayout(goals, today, 1400);
  assert.equal(normal.zoomOut, null);
  assert.equal(normal.spanWidth + 2 * normal.gutter, 1400);
  assert.ok(timelineLayout(goals, today, 1400, 1.25).spanWidth > normal.spanWidth);
  const single = timelineLayout(goals.slice(0, 1), today, 360, 4);
  assert.equal(single.zoomIn, null);
  assert.equal(single.zoomOut, null);
  assert.equal(single.spanWidth + 2 * single.gutter, 360);
  assert.equal(single.slots[0].position, 0.5);
});

test("resizing a timeline keeps single rows visible and allows returning to automatic height", () => {
  const layout = { compact: false, extraRows: 0 };
  const project = (height: number | null) => timelineHeight(layout, false, false, height);
  const automatic = project(null);
  assert.equal(automatic.height, 304);
  assert.equal(automatic.stretch, 0);
  assert.equal(project(424).height, 424);
  assert.ok(project(424).stretch > 0);
  assert.equal(project(10000).height, automatic.max);
  assert.equal(project(280).dense, true);
  const small = project(0);
  assert.equal(small.height, 184);
  assert.equal(small.trackHeight, small.height);
  assert.equal(small.compact, true);
  assert.deepEqual(project(null), automatic);
  const overview = timelineHeight(layout, true, false, 0);
  assert.equal(overview.height, 216);
  assert.equal(overview.short, true);
  assert.equal(overview.trackHeight, overview.height);
});

test("short timelines preserve stacked rows in a scrollable track and automatic sizing fits every row", () => {
  const layout = { compact: true, extraRows: 2 };
  const overview = timelineHeight(layout, true, false, 230);
  assert.equal(overview.height, 230);
  assert.ok(overview.trackHeight > overview.height);
  assert.equal(overview.compact, false);
  assert.equal(overview.dense, true);
  const desktop = timelineHeight(layout, false, false, 200);
  const mobile = timelineHeight(layout, false, true, 200);
  assert.equal(mobile.height, desktop.height);
  assert.ok(mobile.step < desktop.step);
  assert.ok(mobile.trackHeight > mobile.height && mobile.trackHeight < desktop.trackHeight);
  for (const [shared, narrow, height] of [[true, false, 712], [false, false, 516], [false, true, 382]] as const) {
    const automatic = timelineHeight(layout, shared, narrow, null);
    assert.equal(automatic.height, height);
    assert.equal(automatic.trackHeight, height);
    assert.equal(automatic.stretch, 0);
  }
  const manyRows = timelineHeight({ compact: true, extraRows: 8 }, true, false, null);
  assert.ok(manyRows.height > 960 && manyRows.height <= manyRows.max);
});

test("monthly calendar starts on Monday, includes leap days and wraps full weeks", () => {
  assert.equal(monthGrid("2027-02")[0], "2027-02-01");
  assert.equal(monthGrid("2027-02").length, 28);
  assert.equal(monthGrid("2028-02").filter(Boolean).length, 29);
  assert.equal(monthGrid("2027-05").length, 42);
  assert.equal(monthGrid("2027-01")[4], "2027-01-01");
  assert.equal(monthGrid("2027-01")[34], "2027-01-31");
});
