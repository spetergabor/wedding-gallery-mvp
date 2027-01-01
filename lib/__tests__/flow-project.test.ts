import assert from "node:assert/strict";
import test from "node:test";
import { goalComplete, monthGrid, parseDeadline } from "../flow-project";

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

test("monthly calendar starts on Monday, includes leap days and wraps full weeks", () => {
  assert.equal(monthGrid("2027-02")[0], "2027-02-01");
  assert.equal(monthGrid("2027-02").length, 28);
  assert.equal(monthGrid("2028-02").filter(Boolean).length, 29);
  assert.equal(monthGrid("2027-05").length, 42);
  assert.equal(monthGrid("2027-01")[4], "2027-01-01");
  assert.equal(monthGrid("2027-01")[34], "2027-01-31");
});
