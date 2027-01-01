"use client";

import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Images,
  ListChecks,
  Maximize,
  Milestone,
  Minus,
  NotebookPen,
  Pencil,
  Plus,
  Trash2,
  Waypoints,
  X,
} from "lucide-react";
import type { AdminLanguage } from "@/lib/admin-language";
import {
  filterOverviewGoals,
  flowNoteLimit,
  goalComplete,
  monthGrid,
  shiftDeadline,
  timelineHeight,
  timelineLayout,
  type FlowGoal,
  type FlowOverview,
  type FlowProject,
  type FlowTask,
  type TimelineZoom,
} from "@/lib/flow-project";
import { saveFlow } from "./actions";
import { flowCopy } from "./copy";
import { FlowMaterials } from "./flow-materials";
import styles from "./flows.module.css";
import { TimelineResizer, useTimelineHeight } from "./timeline-resizer";
import { dayWidth, useDeadlineDrag } from "./use-deadline-drag";

type View = "timeline" | "milestones" | "calendar";
type RemoveAction = "removeProject" | "removeGoal" | "removeTask" | "removeNote" | "removePhoto";
type Editor = "project" | "goal" | "task" | "note" | RemoveAction;
type Editing = { op: Editor; id?: string; title?: string; date?: string };
const views = [
  { id: "timeline", icon: Waypoints },
  { id: "milestones", icon: ListChecks },
  { id: "calendar", icon: CalendarDays },
] as const;
const phases = ["#f26776", "#557df4", "#26c4ae", "#cec9ff"];
const silkTones = ["#ff998b", "#87b6ff", "#50e0cb", "#c9aeff"];
const projectHref = (id: string, goal?: string) =>
  "/admin/flows?project=" + encodeURIComponent(id) + (goal ? "&goal=" + encodeURIComponent(goal) : "");
const monthKey = (date: string) => date.slice(0, 7);
const count = (goal: FlowGoal) => goal.tasks.filter((task) => task.done).length;
const ratio = (goal: FlowGoal) => `${count(goal)}/${goal.tasks.length}`;

function moveMonth(month: string, offset: number) {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}

const silkThreads = 34;
const silk = (
  <svg className={styles.silk} aria-hidden="true" viewBox="0 -152 736 304" preserveAspectRatio="none">
    <defs>
      <linearGradient id="silk-thread">
        <stop stopColor="#fc9577" />
        <stop offset=".34" stopColor="#e7a6eb" />
        <stop offset=".51" stopColor="#769bff" />
        <stop offset=".65" stopColor="#52d9c8" />
        <stop offset=".81" stopColor="#80b5ff" />
        <stop offset="1" stopColor="#bd92ff" />
      </linearGradient>
    </defs>
    {Array.from({ length: silkThreads }, (_, i) => {
      // Only the handles spread out. Every thread crosses y=0 at the same
      // anchors, with mirrored Bézier handles for a smooth change of side.
      const t = i / (silkThreads - 1);
      return (
        <path
          key={i}
          d={`M0 0 C32 ${-8 - 6 * t} 68 ${-8 - 13 * t} 104 0
            S220 ${3 + 47 * t} 280 0
            S490 ${-4 - 114 * t} 570 0
            S692 ${4 + 8 * t} 736 0`}
          stroke="url(#silk-thread)"
          strokeWidth=".76"
          opacity={0.25 + 0.55 * Math.abs(2 * t - 1)}
          fill="none"
        />
      );
    })}
  </svg>
);

function Meter({ value, total }: { value: number; total: number }) {
  return (
    <div className={styles.meter}>
      <span style={{ width: total ? (value / total) * 100 + "%" : "0%" }} />
    </div>
  );
}

function FlowDialog({
  editing,
  goal,
  copy,
  close,
  submit,
  pending,
  error,
}: {
  editing: Editing;
  goal?: FlowGoal;
  copy: typeof flowCopy.hu;
  close: () => void;
  submit: (form: FormData, remove?: RemoveAction) => void;
  pending: boolean;
  error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLTextAreaElement>("textarea[name=body]")?.focus();
    return () => dialog.close();
  }, []);
  const { op, id } = editing;
  const editors: Partial<Record<Editor, { heading: string; remove: RemoveAction }>> = {
    project: { heading: id ? copy.rename : copy.addProject, remove: "removeProject" },
    goal: { heading: id ? copy.edit : copy.addGoal, remove: "removeGoal" },
    task: { heading: copy.edit, remove: "removeTask" },
    note: { heading: id ? copy.editNote : copy.addNote, remove: "removeNote" },
  };
  const editor = editors[op];
  const removing = !editor;

  return (
    <dialog
      ref={ref}
      aria-labelledby="flow-heading"
      className={styles.dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) close();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(new FormData(event.currentTarget));
        }}
      >
        <div className={styles.row}>
          <h2 id="flow-heading">{editor?.heading ?? copy.confirm}</h2>
          <button type="button" className={styles.icon} onClick={close} disabled={pending} aria-label={copy.cancel}>
            <X size={18} />
          </button>
        </div>
        {removing ? (
          <div>
            <strong>{op === "removeNote" && editing.title && editing.title.length > 180
              ? editing.title.slice(0, 180) + "…"
              : editing.title}</strong>
            {(op === "removeGoal" || op === "removeProject") && <p>{copy.cascade}</p>}
          </div>
        ) : op === "note" ? (
          <label>
            {copy.note}
            <textarea
              name="body"
              rows={7}
              autoFocus
              required
              maxLength={flowNoteLimit}
              defaultValue={editing.title}
              placeholder={copy.noteHint}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
          </label>
        ) : (
          <>
            <label>
              {op === "project" ? copy.projectTitle : op === "goal" ? copy.goalTitle : copy.addTask}
              <input
                name="title"
                autoFocus
                defaultValue={editing.title}
                required
                pattern={".*\\S.*"}
                maxLength={op === "project" ? 100 : op === "goal" ? 80 : 180}
                placeholder={op === "project" ? copy.example : op === "goal" ? copy.goalExample : ""}
              />
            </label>
            {op === "goal" && (
              <>
                <div className={styles.fields}>
                  <label>
                    {copy.date}
                    <input type="date" name="date" min="1000-01-01" max="9999-12-31" required defaultValue={editing.date} />
                  </label>
                  <label>
                    {copy.phase}
                    <select name="phase" defaultValue={id ? goal?.phase : 0}>
                      {copy.phases.map((label, i) => (
                        <option key={i} value={i}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {!id && (
                  <label>
                    {copy.steps}
                    <textarea name="tasks" rows={5} required placeholder={copy.stepExample} maxLength={18099} />
                  </label>
                )}
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className={styles.buttons}>
          {id && editor && (
            <button type="button" disabled={pending} className={styles.remove} onClick={() => submit(new FormData(), editor.remove)}>
              <Trash2 size={15} />
              {copy.remove}
            </button>
          )}
          <button type="button" disabled={pending} onClick={close}>
            {copy.cancel}
          </button>
          <button className={removing ? styles.danger : styles.primary} disabled={pending}>
            {removing ? copy.remove : copy.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function FlowBoard({
  projects,
  overviewGoals,
  initialGoalId,
  project,
  language,
  today,
  workspace,
  workspaceBanner,
}: FlowOverview & {
  initialGoalId: string;
  project: FlowProject | null;
  language: AdminLanguage;
  today: string;
  workspace: string;
  workspaceBanner: React.ReactNode;
}) {
  const router = useRouter();
  const copy = flowCopy[language];
  const [view, setView] = useState<View>("timeline");
  const [goalId, setGoalId] = useState(initialGoalId);
  const [month, setMonth] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [goals, previewToggle] = useOptimistic(project?.goals ?? [], (items, task: FlowTask) =>
    items.map((goal) =>
      goal.tasks.some((t) => t.id === task.id)
        ? { ...goal, tasks: goal.tasks.map((t) => (t.id === task.id ? { ...t, done: !task.done } : t)) }
        : goal,
    ),
  );
  const defaultIndex = project?.goals.findIndex((g) => !goalComplete(g)) ?? -1;
  const selected = goals.find((g) => g.id === goalId) ?? goals[Math.max(0, defaultIndex)];
  const completed = goals.filter(goalComplete).length;
  const currentMonth = month || monthKey(selected?.dueDate ?? today);
  const monthGoals = goals.filter((g) => monthKey(g.dueDate) === currentMonth);
  const locale = { hu: "hu-HU", de: "de-AT", en: "en-GB" }[language];
  const format = (day: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(day + "T12:00Z"));
  const monthTitle = (m: string) => format(m + "-01", { year: "numeric", month: "long" });
  const calendarMode = view === "calendar";
  const displayed = calendarMode && !monthGoals.includes(selected) ? monthGoals[0] : selected;
  const [hiddenProjects, setHiddenProjects] = useState<Set<string>>(() => new Set());
  const [showCompleted, setShowCompleted] = useState(true);
  const filterKey = project ? null : "spetly:flows:hidden:" + workspace;
  useLayoutEffect(() => {
    if (!filterKey) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(filterKey) ?? "null");
      // Older tabs saved only the array of hidden project IDs.
      const ids = Array.isArray(saved) ? saved : saved?.hiddenProjects;
      if (Array.isArray(ids) && ids.every((id) => typeof id === "string")) {
        setHiddenProjects(new Set(ids));
        setShowCompleted(saved.showCompleted !== false);
      }
    } catch {
      // Storage can be disabled. Filtering still works in memory.
    }
  }, [filterKey]);
  const { visibleGoals, allProjectsSelected, hasSelectedProjects } =
    filterOverviewGoals(overviewGoals, hiddenProjects, showCompleted);
  const points = project ? goals : visibleGoals;
  const dateRange = points.length
    ? [
        ...new Set([monthTitle(monthKey(points[0].dueDate)), monthTitle(monthKey(points[points.length - 1].dueDate))]),
      ].join(" – ")
    : "";
  const timelineRef = useRef<HTMLDivElement>(null);
  const [timelineWidth, setTimelineWidth] = useState(0);
  const [zoom, setZoom] = useState<TimelineZoom>(project ? 1 : "fit");
  const [showOverviewTimeline, setShowOverviewTimeline] = useState(true);
  const zoomScroll = useRef<number | null>(null);
  const timelineVisible = points.length > 0 && (project ? view === "timeline" : showOverviewTimeline);
  const heightControl = useTimelineHeight(workspace, project?.id);
  const layout = timelineLayout(timelineVisible ? points : [], today, timelineWidth, zoom);
  const narrow = timelineWidth <= 740;
  const size = timelineHeight(layout, !project, narrow, heightControl.height);
  const panStart = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const todayRef = useRef<HTMLTimeElement>(null);
  const openTimeline = useRef<string | undefined>(undefined);
  const selectedNode = useRef<HTMLSpanElement>(null);
  const selectedDate = selected?.dueDate ?? visibleGoals.find((g) => g.id === goalId)?.dueDate;
  const drag = useDeadlineDrag((goal, date) => {
    const form = new FormData();
    form.set("projectId", goal.projectId);
    form.set("goalId", goal.id);
    form.set("previous", goal.dueDate);
    form.set("date", date);
    send("reschedule", form, undefined, () => choose(goal.id));
  });

  function revealTimeline(centerToday: boolean) {
    const strip = timelineRef.current;
    const node = centerToday ? todayRef.current : selectedNode.current;
    if (!strip || !node) return;

    const viewport = strip.getBoundingClientRect();
    const target = node.getBoundingClientRect();
    if (centerToday || target.left < viewport.left + 12 || target.right > viewport.right - 12) {
      strip.scrollLeft += target.left + target.width / 2 - viewport.left - viewport.width / 2;
    }
    if (centerToday) strip.scrollTop = (strip.scrollHeight - strip.clientHeight) / 2;
  }

  useLayoutEffect(() => {
    const strip = timelineRef.current;
    if (!strip) return;
    const measure = () => setTimelineWidth(strip.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [timelineVisible]);

  useLayoutEffect(() => {
    const strip = timelineRef.current;
    if (strip && strip.clientWidth !== timelineWidth) return;
    const key = project?.id ?? "overview";
    const opening = openTimeline.current !== key;
    openTimeline.current = strip ? key : undefined;
    if (!strip) return;
    if (zoomScroll.current !== null) {
      strip.scrollLeft = zoomScroll.current;
      zoomScroll.current = null;
    } else {
      revealTimeline(!goalId || (opening && !initialGoalId));
    }
  }, [timelineVisible, project?.id, initialGoalId, goalId, selected?.id, selectedDate, timelineWidth, zoom]);

  useLayoutEffect(() => {
    const strip = timelineRef.current;
    if (!strip || strip.scrollHeight <= strip.clientHeight) return;
    // Keep stacked rows reachable, even when the user makes the viewport very short.
    strip.scrollTop = (strip.scrollHeight - strip.clientHeight) / 2;
    const target = selectedNode.current?.getBoundingClientRect();
    if (!target || !goalId) return;
    const viewport = strip.getBoundingClientRect();
    if (target.top < viewport.top || target.bottom > viewport.bottom) {
      strip.scrollTop += target.top + target.height / 2 - viewport.top - viewport.height / 2;
    }
  }, [timelineVisible, size.height, size.trackHeight, goalId, selectedDate, zoom]);
  const status = (g: FlowGoal) =>
    goalComplete(g) ? copy.done : g.dueDate < today ? copy.late : count(g) ? copy.active : copy.planned;
  const open = (item: Editing | null) => {
    if (pending && item) return;
    setError("");
    setEditing(item);
  };
  function choose(id: string) {
    setGoalId(id);
    setMonth("");
  }
  function changeMonth(value: string) {
    setMonth(value);
    const first =
      goals.find((g) => monthKey(g.dueDate) === value && !goalComplete(g)) ??
      goals.find((g) => monthKey(g.dueDate) === value);
    if (first) setGoalId(first.id);
  }
  function newGoal(day?: string) {
    open({ op: "goal", date: day ?? (calendarMode && currentMonth !== monthKey(today) ? currentMonth + "-01" : today) });
  }
  function send(op: Editor | "toggle" | "reschedule", form: FormData, task?: FlowTask, after?: () => void) {
    if (pending) return;
    form.set("op", op);
    form.set("workspace", workspace);
    // A reschedule always targets the dragged point, independent of the current selection.
    if (op !== "reschedule") {
      if (project && (op !== "project" || editing?.id)) form.set("projectId", project.id);
      if (displayed && (op !== "goal" || editing?.id)) form.set("goalId", displayed.id);
    }
    if (task || editing?.op === "task" || editing?.op === "removeTask") form.set("taskId", task?.id ?? editing?.id ?? "");
    if (op === "note" || op === "removeNote") form.set("noteId", editing?.id ?? "");
    if (op === "removePhoto") form.set("photoId", editing?.id ?? "");
    if (op === "toggle" && task) form.set("done", String(!task.done));
    setError("");
    startTransition(async () => {
      try {
        if (op === "toggle" && task) previewToggle(task);
        const result = await saveFlow(form);
        if (result.error) {
          setError(copy[result.error]);
          return;
        }
        if (op === "project" && result.createdId) {
          router.push(projectHref(result.createdId));
          setView("timeline");
          choose("");
        } else if (op === "removeProject") {
          router.replace("/admin/flows");
        } else if (op === "goal") {
          choose(result.createdId ?? displayed?.id ?? "");
        } else if (op === "removeGoal") {
          choose("");
        } else if (displayed) {
          setGoalId(displayed.id);
        }
        after?.();
        open(null);
      } catch {
        setError(copy.failure);
      }
    });
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    send("task", new FormData(form), undefined, () => form.reset());
  }

  function detail(g: FlowGoal) {
    return (
      <div className={styles.detail} key={g.id}>
        <div className={styles.info}>
          <span className={styles.cap}>
            <i className={styles.dot} style={{ background: phases[g.phase] }} />
            {copy.phases[g.phase]}
          </span>
          <div className={styles.row}>
            <h3>{g.title}</h3>
            <button
              type="button"
              className={styles.icon}
              aria-label={copy.edit + " · " + g.title}
              onClick={() => open({ op: "goal", id: g.id, title: g.title, date: g.dueDate })}
            >
              <Pencil size={15} />
            </button>
          </div>
          <p className={styles.date}>
            <CalendarDays size={15} />
            {format(g.dueDate, { dateStyle: "long" })}
          </p>
          <Meter value={count(g)} total={g.tasks.length} />
          <div className={styles.row} aria-live="polite">
            <span className={goalComplete(g) ? styles.done : g.dueDate < today ? styles.late : ""}>
              {goalComplete(g) && "✓ "}
              {status(g)}
            </span>
            <span>
              {copy.tasks} · {ratio(g)}
            </span>
          </div>
        </div>
        <div className={styles.tasks}>
          {g.tasks.map((task) => (
            <div className={styles.step} key={task.id}>
              <label>
                <input
                  type="checkbox"
                  checked={task.done}
                  disabled={pending}
                  onChange={() => send("toggle", new FormData(), task)}
                />
                <span>{task.title}</span>
              </label>
              <button
                type="button"
                disabled={pending}
                className={styles.icon}
                aria-label={copy.edit + " · " + task.title}
                onClick={() => open({ op: "task", id: task.id, title: task.title })}
              >
                <Pencil size={14} />
              </button>
            </div>
          ))}
          <form onSubmit={addTask} className={styles.add}>
            <Plus size={16} />
            <input
              name="title"
              required
              pattern={".*\\S.*"}
              maxLength={180}
              placeholder={copy.addTask}
              aria-label={copy.addTask}
              disabled={pending}
            />
            <button disabled={pending}>{copy.add}</button>
          </form>
        </div>
        {project && (
          <FlowMaterials
            goal={g}
            workspace={workspace}
            projectId={project.id}
            copy={copy}
            pending={pending}
            startTransition={startTransition}
            editNote={(note) => open({ op: "note", id: note?.id, title: note?.body })}
            removePhoto={(photo) => open({ op: "removePhoto", id: photo.id, title: photo.filename })}
          />
        )}
      </div>
    );
  }

  function projectFilters() {
    const options = projects.filter((p) => p.total > 0);

    function applyFilter(hidden: Set<string>, includeCompleted = showCompleted) {
      setHiddenProjects(hidden);
      setShowCompleted(includeCompleted);
      setZoom("fit");
      if (!filterKey) return;
      try {
        if (hidden.size || !includeCompleted) {
          sessionStorage.setItem(filterKey, JSON.stringify({ hiddenProjects: [...hidden], showCompleted: includeCompleted }));
        } else {
          sessionStorage.removeItem(filterKey);
        }
      } catch {
        // Keep the current selection even if this tab cannot store it.
      }
    }

    return (
      <div className={styles.projectFilters} role="group" aria-label={copy.timelineProjects}>
        {options.length > 1 && (
          <label>
            <input
              type="checkbox"
              checked={allProjectsSelected}
              ref={(input) => {
                if (input) input.indeterminate = !allProjectsSelected && hasSelectedProjects;
              }}
              onChange={(event) => applyFilter(new Set(event.target.checked ? [] : options.map((p) => p.id)))}
            />
            {copy.allProjects}
          </label>
        )}
        {options.map(({ id, title, color }) => (
          <label key={id} style={{ "--tone": color } as React.CSSProperties}>
            <input
              type="checkbox"
              checked={!hiddenProjects.has(id)}
              onChange={(event) => {
                const hidden = new Set(hiddenProjects);
                if (event.target.checked) hidden.delete(id);
                else hidden.add(id);
                applyFilter(hidden);
              }}
            />
            <span>{title}</span>
          </label>
        ))}
        <div className={styles.milestoneFilter}>
          <button
            type="button"
            role="switch"
            aria-checked={showCompleted}
            onClick={() => applyFilter(hiddenProjects, !showCompleted)}
          >
            <span aria-hidden="true" />
            {copy.showCompleted}
          </button>
          <span role="status">
            {copy.views[1]} · {visibleGoals.length}{visibleGoals.length !== overviewGoals.length && "/" + overviewGoals.length}
          </span>
        </div>
      </div>
    );
  }

  function timeline() {
    const preview = drag.preview;
    const { compact, dense } = size;
    const percent = layout.scale < 0.01 ? "<1%" : Math.round(layout.scale * 100) + "%";

    function nodeProps(index: number, tone: string) {
      const { position, shared, row } = layout.slots[index];
      const goal = points[index];
      const owner = "project" in goal ? goal.project : project;
      return {
        className: styles.node,
        "data-shared": shared || undefined,
        style: { "--tone": tone, "--position": position, "--row": row } as React.CSSProperties,
        onPointerDown(event: React.PointerEvent<HTMLButtonElement | HTMLAnchorElement>) {
          if (pending || !owner) return;
          // Touching the caption still allows native page scrolling and tapping through.
          if (event.pointerType === "touch" && !(event.target as Element).closest(`.${styles.orb}`)) {
            drag.moved.current = false;
            return;
          }
          drag.start(event, {
            id: goal.id,
            title: goal.title,
            dueDate: goal.dueDate,
            projectId: owner.id,
            projectTitle: project ? undefined : owner.title,
            color: tone,
          }, timelineRef.current);
        },
        onPointerMove: drag.drag,
        onPointerUp: drag.drop,
        onLostPointerCapture: drag.cancel,
        onPointerCancel: drag.cancel,
      };
    }

    function changeZoom(next: TimelineZoom | null) {
      const strip = timelineRef.current;
      if (!strip || next === null || next === zoom) return;
      // Keep a visible selection under the same point, or zoom around the viewport centre.
      const viewport = strip.getBoundingClientRect();
      const target = selectedNode.current?.getBoundingClientRect();
      const x = goalId && target ? target.left + target.width / 2 - viewport.left : -1;
      const anchor = x >= 0 && x <= viewport.width ? x : viewport.width / 2;
      const offset = strip.scrollLeft + anchor - layout.gutter;
      zoomScroll.current = next === "fit" ? 0 : layout.gutter + offset * (next / layout.scale) - anchor;
      setZoom(next);
    }

    return (
      <>
        <div className={styles.timelineTools}>
          <strong>{dateRange}</strong>
          <span>{preview ? copy.drop : copy.drag} ↔</span>
          <div className={styles.zoom} role="group" aria-label={copy.zoom}>
            <div className={styles.scale}>
              <button
                type="button"
                aria-label={copy.zoomOut}
                title={copy.zoomOut}
                disabled={layout.zoomOut === null}
                onClick={() => changeZoom(layout.zoomOut)}
              >
                <Minus size={16} />
              </button>
              <button
                type="button"
                title={copy.resetZoom}
                aria-label={percent + " · " + copy.resetZoom}
                onClick={() => changeZoom(1)}
              >
                {percent}
              </button>
              <button
                type="button"
                aria-label={copy.zoomIn}
                title={copy.zoomIn}
                disabled={layout.zoomIn === null}
                onClick={() => changeZoom(layout.zoomIn)}
              >
                <Plus size={16} />
              </button>
            </div>
            <button type="button" className={styles.fit} aria-pressed={zoom === "fit"} onClick={() => changeZoom("fit")}>
              <Maximize size={15} />
              {project ? copy.fit : copy.fitAll}
            </button>
          </div>
          <button type="button" className={styles.todayButton} onClick={() => revealTimeline(true)}>
            <CalendarDays size={15} aria-hidden="true" />
            {copy.today}
          </button>
        </div>
        <div className={styles.timeline}>
          <div
            ref={timelineRef}
            id="flow-timeline"
            className={styles.scroller}
            role="group"
            aria-label={project ? copy.views[0] : copy.sharedTimeline}
            style={size.trackHeight > size.height ? { height: size.height } : undefined}
          >
            <div
              className={styles.track}
              data-compact={compact || undefined}
              data-narrow={narrow || undefined}
              data-dense={dense || undefined}
              data-short={size.short || undefined}
              data-fitted={(layout.zoomOut === null && size.trackHeight === size.height) || undefined}
              style={
                {
                  "--gutter": layout.gutter + "px",
                  "--span": layout.spanWidth + "px",
                  "--caption-width": layout.captionWidth + "px",
                  height: size.trackHeight,
                  "--row-step": size.step + "px",
                  "--stretch": size.stretch + "px",
                } as React.CSSProperties
              }
              onPointerDown={(event) => {
                const strip = timelineRef.current;
                if (event.target !== event.currentTarget || event.pointerType !== "mouse" || event.button !== 0) return;
                if (!strip || (strip.scrollWidth <= strip.clientWidth && strip.scrollHeight <= strip.clientHeight)) return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                panStart.current = { x: event.clientX, y: event.clientY, scrollLeft: strip.scrollLeft, scrollTop: strip.scrollTop };
              }}
              onPointerMove={(event) => {
                const strip = timelineRef.current;
                if (strip && event.pointerType === "mouse" && event.currentTarget.hasPointerCapture(event.pointerId)) {
                  strip.scrollLeft = panStart.current.scrollLeft + panStart.current.x - event.clientX;
                  strip.scrollTop = panStart.current.scrollTop + panStart.current.y - event.clientY;
                }
              }}
            >
              {visibleGoals.map((g, index) => {
                const label = [
                  g.project.title, g.title, format(g.dueDate, { dateStyle: "long" }),
                  g.done ? copy.done : g.dueDate < today ? copy.late : "",
                ].filter(Boolean).join(" · ");
                return (
                  <Link
                    key={g.id}
                    href={projectHref(g.project.id, g.id)}
                    prefetch={false}
                    draggable={false}
                    aria-label={label}
                    title={label}
                    onClick={(event) => {
                      if (pending || (event.detail && drag.moved.current)) event.preventDefault();
                    }}
                    {...nodeProps(index, g.project.color)}
                  >
                    <span className={styles.orb} title={copy.drag} aria-hidden="true">
                      {g.done && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className={styles.caption} ref={g.id === goalId ? selectedNode : null}>
                      <time dateTime={g.dueDate}>{format(g.dueDate)}</time>
                      <strong>{g.title}</strong>
                      <small>{g.project.title}</small>
                    </span>
                  </Link>
                );
              })}
              {goals.map((g, index) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={(event) => {
                    if (!event.detail || !drag.moved.current) choose(g.id);
                  }}
                  aria-pressed={g === displayed}
                  {...nodeProps(index, silkTones[g.phase])}
                  title={compact ? [g.title, format(g.dueDate, { dateStyle: "long" }), status(g)].join(" · ") : undefined}
                >
                  <span className={styles.orb} title={copy.drag} aria-hidden="true">
                    {goalComplete(g) && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span className={styles.caption} ref={g === displayed ? selectedNode : null}>
                    <time dateTime={g.dueDate}>
                      {compact
                        ? format(g.dueDate, { month: "2-digit", day: "2-digit" }).replace(/\s/g, "")
                        : format(g.dueDate)}
                    </time>
                    <strong>{g.title}</strong>
                    <small>
                      {!compact && goalComplete(g) ? copy.done : ratio(g)}
                      {!compact && status(g) === copy.late && " · " + copy.late}
                    </small>
                  </span>
                </button>
              ))}
              {silk}
              <time
                ref={todayRef}
                className={styles.todayMarker}
                dateTime={today}
                aria-current="date"
                data-edge={layout.edge}
                data-shared={dense || compact || layout.sharedToday || undefined}
                style={{ "--position": layout.today } as React.CSSProperties}
              >
                <span>{copy.today} · {format(today, { dateStyle: "medium" })}</span>
              </time>
            </div>
          </div>
          {preview && (
            <div
              className={styles.ruler}
              style={{ "--tone": preview.goal.color, "--x": preview.x + "px", "--y": preview.y + "px" } as React.CSSProperties}
            >
              <div className={styles.preview}>
                {preview.goal.projectTitle && <small>{preview.goal.projectTitle}</small>}
                <strong>{preview.goal.title}</strong>
                <time dateTime={preview.date}>{format(preview.date, { dateStyle: "long" })}</time>
              </div>
              <div className={styles.ticks}>
                {Array.from({ length: 25 }, (_, i) => {
                  const day = shiftDeadline(preview.date, i - 12);
                  return (
                    <span
                      key={i}
                      style={{ width: dayWidth }}
                      aria-current={i === 12 ? "date" : undefined}
                      hidden={i !== 12 && day === preview.date}
                    >
                      {format(day, { weekday: "short" })}
                      <strong>{Number(day.slice(-2))}</strong>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <TimelineResizer size={size} control={heightControl} copy={copy} />
        {project && (
          <div className={styles.phases}>
            {copy.phases.map((name, i) => (
              <span key={name}>
                <i className={styles.dot} style={{ background: silkTones[i] }} />
                {name}
              </span>
            ))}
          </div>
        )}
      </>
    );
  }

  function milestones(list: FlowGoal[]) {
    return (
      <div className={styles.axis}>
        {list.map((g) => (
          <button
            key={g.id}
            type="button"
            className={styles.entry}
            onClick={() => choose(g.id)}
            aria-pressed={g === displayed}
          >
            <time dateTime={g.dueDate}>{format(g.dueDate, { month: "short", day: "numeric", year: "numeric" })}</time>
            <span
              className={styles.orb}
              style={{ borderColor: phases[g.phase], background: goalComplete(g) ? phases[g.phase] : undefined }}
            >
              {goalComplete(g) ? <Check size={14} /> : g === displayed ? "●" : ""}
            </span>
            <span>
              <strong>{g.title}</strong>
              <small>
                {copy.phases[g.phase]} · {ratio(g)} · {status(g)}
                {g.notes.length > 0 && (
                  <span className={styles.materialCount}><NotebookPen size={12} aria-label={copy.notes} /> {g.notes.length}</span>
                )}
                {g.photos.length > 0 && (
                  <span className={styles.materialCount}><Images size={12} aria-label={copy.photos} /> {g.photos.length}</span>
                )}
              </small>
            </span>
          </button>
        ))}
      </div>
    );
  }

  function calendar() {
    return (
      <div className={styles.calendar}>
        <div className={styles.row}>
          <h3>{monthTitle(currentMonth)}</h3>
          <div className={styles.switcher}>
            <button
              type="button"
              aria-label={copy.prev}
              disabled={currentMonth === "1000-01"}
              onClick={() => changeMonth(moveMonth(currentMonth, -1))}
            >
              <ChevronLeft size={16} />
            </button>
            <button type="button" onClick={() => changeMonth(monthKey(today))}>
              {copy.today}
            </button>
            <button
              type="button"
              aria-label={copy.next}
              disabled={currentMonth === "9999-12"}
              onClick={() => changeMonth(moveMonth(currentMonth, 1))}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <div className={styles.dates}>
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>{format("2024-01-0" + (1 + i), { weekday: "short" })}</span>
          ))}
          {monthGrid(currentMonth).map((day, i) =>
            day ? (
              <div className={styles.day} key={day}>
                <button
                  type="button"
                  aria-label={copy.addGoal + " · " + format(day)}
                  onClick={() => newGoal(day)}
                  aria-current={day === today ? "date" : undefined}
                >
                  {Number(day.slice(-2))}
                </button>
                {monthGoals
                  .filter((g) => g.dueDate === day)
                  .map((g) => (
                    <button
                      type="button"
                      className={styles.event}
                      style={{ "--tone": phases[g.phase] } as React.CSSProperties}
                      key={g.id}
                      onClick={() => choose(g.id)}
                      aria-pressed={g === displayed}
                      aria-label={g.title + " · " + ratio(g)}
                    >
                      <i className={styles.dot} />
                      <span>
                        {goalComplete(g) ? "✓ " : ""}
                        {g.title}
                      </span>
                    </button>
                  ))}
              </div>
            ) : (
              <div key={i} />
            ),
          )}
        </div>
        {!monthGoals.length && <p>{copy.noGoals}</p>}
        <div className={styles.mobile}>{monthGoals.length > 0 && milestones(monthGoals)}</div>
      </div>
    );
  }

  function overview() {
    if (!projects.length) {
      return (
        <div className={styles.empty}>
          <Waypoints size={30} />
          <h2>{copy.first}</h2>
          <p>{copy.hint}</p>
          <button type="button" className={styles.primary} onClick={() => open({ op: "project" })}>
            <Plus size={16} />
            {copy.addProject}
          </button>
        </div>
      );
    }

    return (
      <section className={styles.overview} aria-labelledby="flow-projects" aria-busy={pending}>
        <div className={styles.overviewTitle}>
          <h2 id="flow-projects">{copy.projects}</h2>
          <span>{projects.length}</span>
          {overviewGoals.length ? (
            <button
              type="button"
              className={styles.timelineToggle}
              aria-expanded={showOverviewTimeline}
              onClick={() => setShowOverviewTimeline(!showOverviewTimeline)}
            >
              <Waypoints size={16} aria-hidden="true" />
              {copy.sharedTimeline}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          ) : <div>{silk}</div>}
        </div>
        {overviewGoals.length > 0 && showOverviewTimeline && (
          <div className={styles.sky}>
            {projectFilters()}
            {timelineVisible ? timeline() : (
              <p className={styles.filterHint}>{hasSelectedProjects ? copy.noOpenMilestones : copy.selectProjects}</p>
            )}
          </div>
        )}
        <ul className={styles.projectGrid}>
          {projects.map(({ id, title, color, completed, total, next }) => (
            <li key={id}>
              <Link href={projectHref(id)} prefetch={false} className={styles.projectCard} style={{ "--tone": color } as React.CSSProperties}>
                <div className={styles.cardTitle}>
                  <i className={styles.dot} />
                  <h3>{title}</h3>
                  <ArrowRight size={19} aria-hidden="true" />
                </div>
                <div className={styles.cardProgress}>
                  <span>{copy.completedMilestones}</span>
                  <strong>{completed}/{total}</strong>
                </div>
                <Meter value={completed} total={total} />
                <div className={styles.cardNext}>
                  {next ? (
                    <>
                      <div className={styles.row}>
                        <span>{copy.nextMilestone}</span>
                        <time dateTime={next.dueDate} className={next.dueDate < today ? styles.overdue : undefined}>
                          <CalendarDays size={13} aria-hidden="true" />
                          {format(next.dueDate, { dateStyle: "medium" })}
                        </time>
                      </div>
                      <strong title={next.title}>
                        <span>{next.title}</span>
                      </strong>
                    </>
                  ) : total ? (
                    <span className={styles.done}><Check size={17} />{copy.finished}</span>
                  ) : (
                    <span><CircleDashed size={16} />{copy.noMilestones}</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <main className={styles.flow}>
      <header className={styles.toolbar}>
        {project ? (
          <button type="button" className={styles.back} disabled={pending} onClick={() => router.push("/admin/flows")}>
            <ArrowLeft size={17} />
            {copy.projects}
          </button>
        ) : (
          <h1 className={styles.cap}>
            <Milestone size={15} />
            {copy.title}
          </h1>
        )}
        <button type="button" className={styles.link} onClick={() => open({ op: "project" })}>
          <Plus size={15} />
          {copy.addProject}
        </button>
        <button
          type="button"
          className={styles.exit}
          aria-label={copy.exit}
          title={copy.exit}
          disabled={pending}
          onClick={() => router.replace("/admin/dashboard")}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {workspaceBanner}
      {!project ? overview() : (
        <>
          <div className={styles.heading}>
            <div className={styles.project}>
              <select
                aria-label={copy.project}
                value={project.id}
                disabled={pending}
                onChange={(event) => {
                  const href = projectHref(event.target.value);
                  startTransition(() => {
                    router.replace(href);
                    choose("");
                    setError("");
                  });
                }}
              >
                {projects.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.title}{p.id !== project.id && " · " + p.completed + "/" + p.total}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={styles.icon}
                aria-label={copy.rename}
                onClick={() => open({ op: "project", id: project.id, title: project.title })}
              >
                <Pencil size={16} />
              </button>
            </div>
            <div className={styles.progress} aria-live="polite">
              <Meter value={completed} total={goals.length} />
              <span className={goals.length > 0 && completed === goals.length ? styles.done : undefined}>
                {goals.length > 0 && completed === goals.length && "✓ "}
                {copy.views[1]} · {completed}/{goals.length}
              </span>
            </div>
            <button type="button" className={styles.primary} onClick={() => newGoal()}>
              <Plus size={16} />
              {copy.addGoal}
            </button>
            <div className={styles.tabs} role="group" aria-label={copy.view}>
              {views.map(({ id, icon: Icon }, i) => (
                <button
                  type="button"
                  key={id}
                  disabled={pending}
                  aria-pressed={view === id}
                  onClick={() => {
                    setView(id);
                    choose(displayed?.id ?? selected?.id ?? "");
                  }}
                >
                  <Icon size={16} />
                  {copy.views[i]}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.board} aria-busy={pending}>
            {!goals.length && !calendarMode ? (
              <div className={styles.empty}>
                <CircleDashed size={28} />
                <h3>{copy.empty}</h3>
                <p>{copy.emptyHint}</p>
                <button type="button" className={styles.primary} onClick={() => newGoal()}>
                  <ArrowRight size={16} />
                  {copy.addGoal}
                </button>
              </div>
            ) : (
              <div className={view === "milestones" ? styles.split : styles.stack}>
                {calendarMode ? calendar() : view === "milestones" ? milestones(goals) : (
                  <div className={styles.sky}>{timeline()}</div>
                )}
                {displayed && detail(displayed)}
              </div>
            )}
          </div>
        </>
      )}
      {error && !editing && <p role="alert">{error}</p>}
      {editing && (
        <FlowDialog
          editing={editing}
          goal={displayed}
          copy={copy}
          close={() => open(null)}
          submit={(form, remove) => {
            if (remove) {
              open({ ...editing, op: remove });
            } else {
              send(editing.op, form);
            }
          }}
          pending={pending}
          error={error}
        />
      )}
    </main>
  );
}
