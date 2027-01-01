import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronDown, ChevronUp, MoveVertical, RotateCcw } from "lucide-react";
import type { timelineHeight } from "@/lib/flow-project";
import type { flowCopy } from "./copy";
import styles from "./flows.module.css";

type Size = ReturnType<typeof timelineHeight>;

export function useTimelineHeight(workspace: string, projectId?: string) {
  const key = "spetly:flows:height:" + workspace + ":" + (projectId ?? "overview");
  const [height, setHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    try {
      const saved = Number(localStorage.getItem(key));
      setHeight(Number.isSafeInteger(saved) && saved > 0 ? saved : null);
    } catch {
      setHeight(null);
    }
  }, [key]);

  function resize(value: number | null, save: boolean) {
    setHeight(value);
    if (!save) return;
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch {
      // The control still works when browser storage is unavailable.
    }
  }

  return { height, resize };
}

export function TimelineResizer({ size, control, copy }: {
  size: Size;
  control: ReturnType<typeof useTimelineHeight>;
  copy: typeof flowCopy.hu;
}) {
  const drag = useRef<{ id: number; y: number; start: number; previous: number | null } | null>(null);
  const { height, min, max } = size;
  const step = 32;

  function change(value: number, save = true) {
    control.resize(Math.max(min, Math.min(max, Math.round(value))), save);
  }

  function move(event: PointerEvent<HTMLDivElement>, save: boolean) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const delta = event.clientY - active.y;
    if (save) drag.current = null;
    if (Math.abs(delta) < 2) control.resize(active.previous, false);
    else change(active.start + delta, save);
  }

  function cancel() {
    if (drag.current) control.resize(drag.current.previous, false);
    drag.current = null;
  }

  return (
    <div className={styles.heightBar}>
      <button type="button" aria-label={copy.shrinkHeight} title={copy.shrinkHeight} disabled={height <= min}
        onClick={() => change(height - step)}>
        <ChevronUp size={16} />
      </button>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="horizontal"
        aria-controls="flow-timeline"
        aria-label={copy.height}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={height}
        aria-valuetext={height + " px"}
        title={copy.dragHeight}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || drag.current) return;
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, y: event.clientY, start: height, previous: control.height };
        }}
        onPointerMove={(event) => move(event, false)}
        onPointerUp={(event) => move(event, true)}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onBlur={cancel}
        onDoubleClick={() => control.resize(null, true)}
        onKeyDown={(event) => {
          switch (event.key) {
            case "ArrowUp": change(height - (event.shiftKey ? step : 8)); break;
            case "ArrowDown": change(height + (event.shiftKey ? step : 8)); break;
            case "Home": change(min); break;
            case "End": change(max); break;
            case "Enter": control.resize(null, true); break;
            case "Escape": cancel(); break;
            default: return;
          }
          event.preventDefault();
        }}
      >
        <MoveVertical size={14} />
        {copy.height}
        <span>{height} px</span>
      </div>
      <button type="button" aria-label={copy.growHeight} title={copy.growHeight} disabled={height >= max}
        onClick={() => change(height + step)}>
        <ChevronDown size={16} />
      </button>
      <button type="button" aria-label={copy.resetHeight} title={copy.resetHeight} disabled={control.height === null}
        onClick={() => control.resize(null, true)}>
        <RotateCcw size={14} />
      </button>
    </div>
  );
}
