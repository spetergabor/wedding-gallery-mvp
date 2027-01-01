import { useEffect, useRef, useState, type PointerEvent } from "react";
import { shiftDeadline, type FlowGoal } from "@/lib/flow-project";

export const dayWidth = 48;
type Gesture = { id: number; goal: FlowGoal; start: number; left: number; width: number };
type Preview = { goal: FlowGoal; date: string; x: number; edge: number; days: number };

export function useDeadlineDrag(move: (goal: FlowGoal, date: string) => void) {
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

  function start(event: PointerEvent<HTMLButtonElement>, goal: FlowGoal, strip: HTMLDivElement | null) {
    if (!event.isPrimary || event.button !== 0 || !strip) return;
    moved.current = false;
    const { left, width } = strip.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: event.pointerId, goal, start: event.clientX, left, width };
  }

  function drag(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    const { goal, start, left, width } = current;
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
      return { goal, x, edge, date, days };
    });
  }

  function drop(event: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    cancel();
    if (preview && preview.date !== preview.goal.dueDate) move(preview.goal, preview.date);
  }

  return { start, drag, drop, cancel, preview, moved };
}
