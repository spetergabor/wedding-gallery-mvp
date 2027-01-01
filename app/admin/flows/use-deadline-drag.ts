import { useEffect, useRef, useState, type PointerEvent } from "react";
import { shiftDeadline, type FlowGoal } from "@/lib/flow-project";

export const dayWidth = 48;
type DeadlineTarget = Pick<FlowGoal, "id" | "title" | "dueDate"> & {
  projectId: string;
  projectTitle?: string;
  color: string;
};
type DragEvent = PointerEvent<HTMLButtonElement | HTMLAnchorElement>;
type Gesture = { id: number; goal: DeadlineTarget; start: number; left: number; width: number; y: number };
type Preview = { goal: DeadlineTarget; date: string; x: number; y: number; edge: number; days: number };

export function useDeadlineDrag(move: (goal: DeadlineTarget, date: string) => void) {
  const gesture = useRef<Gesture | null>(null);
  const moved = useRef(false);
  const [preview, setPreview] = useState<Preview | null>(null);

  function cancel() {
    gesture.current = null;
    setPreview(null);
  }

  const dragging = Boolean(preview);
  useEffect(() => {
    if (!dragging) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancel);
    };
  }, [dragging]);

  // Holding near an edge continues through dates beyond the visible ruler.
  const edge = preview?.edge;
  useEffect(() => {
    if (!edge) return;
    const timer = window.setInterval(() => {
      setPreview((p) => p && { ...p, date: shiftDeadline(p.date, edge) });
    }, 300);
    return () => window.clearInterval(timer);
  }, [edge]);

  function start(event: DragEvent, goal: DeadlineTarget, strip: HTMLDivElement | null) {
    if (!event.isPrimary || event.button !== 0 || !strip) return;
    moved.current = false;
    const { left, width, top } = strip.getBoundingClientRect();
    // On tall timelines keep the date ruler near the grabbed row, below the sticky toolbar.
    const y = Math.max(196, Math.min(event.clientY, window.innerHeight - 40)) - top;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: event.pointerId, goal, start: event.clientX, left, width, y };
  }

  function drag(event: DragEvent) {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    const { goal, start, left, width, y } = current;
    const dx = event.clientX - start;
    if (!moved.current && Math.abs(dx) < 6) return;
    moved.current = true;
    const pointer = Math.min(width, Math.max(0, event.clientX - left));
    const edge = pointer < 32 && dx < 0 ? -1 : pointer > width - 32 && dx > 0 ? 1 : 0;
    const days = Math.round((pointer + left - start) / dayWidth);
    const x = Math.max(dayWidth / 2, Math.min(width - dayWidth / 2, start - left + days * dayWidth));
    setPreview((previous) => {
      if (previous && previous.days === days && previous.edge === edge) return previous;
      const date = shiftDeadline(previous?.date ?? goal.dueDate, days - (previous?.days ?? 0));
      return { goal, x, y, edge, date, days };
    });
  }

  function drop(event: DragEvent) {
    if (gesture.current?.id !== event.pointerId) return;
    cancel();
    if (preview && preview.date !== preview.goal.dueDate) move(preview.goal, preview.date);
  }

  return { start, drag, drop, cancel, preview, moved };
}
