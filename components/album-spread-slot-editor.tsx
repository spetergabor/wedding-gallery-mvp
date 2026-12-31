"use client";

import Image from "next/image";
import { albumPhotoScale } from "@/lib/album-photo-crop";
import { AlignCenterHorizontal, AlignCenterVertical, LayoutGrid, Magnet, Maximize2, MousePointer2, Move, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent } from "react";
import {
  ALBUM_DESIGN_EXPORT_HEIGHT,
  ALBUM_DESIGN_EXPORT_WIDTH,
  ALBUM_SPREAD_BACKGROUND,
  getAlbumLayoutExportSlotInsetPx,
  getAlbumLayoutGapAtSpine,
  getAlbumLayoutPreviewSlotInsetPx,
  getAlbumLayoutTemplate,
  getAlbumSlotCustomGapInsetsPx,
  getAlbumSlotEdgeInsetsPx
} from "@/lib/album-design-templates";

type FavoritePhoto = {
  id: string;
  filename: string;
  imageUrl: string;
  thumbnailUrl: string;
};

type SpreadItem = {
  id: string;
  slotIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  cropX: number;
  cropY: number;
  photoZoom: number;
  photo: FavoritePhoto;
};

type SlotFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type SpreadTextItem = {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  color: string;
  textAlign: string;
  sortOrder: number;
};

type EditableSpread = {
  id: string;
  title: string | null;
  layoutKey: string;
  slotGapPx?: number | null;
  sortOrder: number;
  items: SpreadItem[];
};

type CropDragState = {
  slotIndex: number;
  startClientX: number;
  startClientY: number;
  startCropX: number;
  startCropY: number;
  width: number;
  height: number;
};

type TextDragState = {
  id: string;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  width: number;
  height: number;
};

type SlotResizeCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

type SlotFrameDragState = {
  slotIndex: number;
  mode: "move" | "resize";
  resizeCorner: SlotResizeCorner;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  snapTargetFrames: SlotFrame[];
  snapToleranceX: number;
  snapToleranceY: number;
};

type SlotAlignmentGuides = {
  vertical: number[];
  horizontal: number[];
};

type SlotDistanceGuide = {
  axis: "horizontal" | "vertical";
  start: number;
  end: number;
  crossPosition: number;
  distancePx: number;
};

type SlotFrameUndoState = {
  frames: Record<number, SlotFrame>;
  slotGapPx?: number | null;
};

const ALBUM_TEXT_FONT_STACKS: Record<string, string> = {
  playfair: '"Playfair Display", Georgia, serif',
  cormorant: '"Cormorant Garamond", Georgia, serif',
  lora: '"Lora", Georgia, serif',
  montserrat: '"Montserrat", Arial, sans-serif'
};

const SLOT_VERTICAL_BARRIERS = [25, 50, 75];
const SLOT_HORIZONTAL_BARRIERS = [50];
const SLOT_SPREAD_CENTER_BARRIER_RELEASE_PERCENT = 4;
const SLOT_PAGE_CENTER_BARRIER_RELEASE_PERCENT = 1.6;
const SLOT_BARRIER_EPSILON = 0.001;
const MIN_SLOT_FRAME_SIZE_PERCENT = 3;
const SLOT_SOFT_ALIGNMENT_SNAP_TOLERANCE_PX = 4;
const SLOT_STRONG_ALIGNMENT_SNAP_TOLERANCE_PX = 10;
const EMPTY_SLOT_ALIGNMENT_GUIDES: SlotAlignmentGuides = { vertical: [], horizontal: [] };
const SLOT_RESIZE_HANDLES: Array<{
  corner: SlotResizeCorner;
  className: string;
  label: string;
}> = [
  {
    corner: "top-left",
    className: "-left-2 -top-2 cursor-nwse-resize",
    label: "Bal felső sarok méretezése"
  },
  {
    corner: "top-right",
    className: "-right-2 -top-2 cursor-nesw-resize",
    label: "Jobb felső sarok méretezése"
  },
  {
    corner: "bottom-left",
    className: "-bottom-2 -left-2 cursor-nesw-resize",
    label: "Bal alsó sarok méretezése"
  },
  {
    corner: "bottom-right",
    className: "-bottom-2 -right-2 cursor-nwse-resize",
    label: "Jobb alsó sarok méretezése"
  }
];

function clampTextLineHeight(value: number) {
  if (!Number.isFinite(value)) {
    return 1.05;
  }

  return Math.min(2.5, Math.max(0.8, value));
}

function clampCropPosition(value: number) {
  if (!Number.isFinite(value)) {
    return 50;
  }

  return Math.min(100, Math.max(0, value));
}

function formatCropPosition(value: number) {
  return clampCropPosition(value).toFixed(2);
}

function stopEdgeAtBarrier(startEdge: number, rawEdge: number, barriers: number[], getReleasePercent: (barrier: number) => number) {
  const orderedBarriers = rawEdge >= startEdge ? [...barriers].sort((left, right) => left - right) : [...barriers].sort((left, right) => right - left);

  for (const barrier of orderedBarriers) {
    const releasePercent = getReleasePercent(barrier);

    if (Math.abs(startEdge - barrier) <= SLOT_BARRIER_EPSILON) {
      if (rawEdge > barrier && rawEdge - barrier <= releasePercent) {
        return barrier;
      }

      if (rawEdge < barrier && barrier - rawEdge <= releasePercent) {
        return barrier;
      }
    }

    if (startEdge < barrier && rawEdge >= barrier && rawEdge - barrier <= releasePercent) {
      return barrier;
    }

    if (startEdge > barrier && rawEdge <= barrier && barrier - rawEdge <= releasePercent) {
      return barrier;
    }
  }

  return rawEdge;
}

function stopFramePositionAtBarriers(rawPosition: number, startPosition: number, size: number, barriers: number[], getReleasePercent: (barrier: number) => number) {
  if (rawPosition === startPosition) {
    return rawPosition;
  }

  const direction = rawPosition > startPosition ? 1 : -1;
  const framePoints = [0, size / 2, size];
  const stoppedPositions = framePoints.map((offset) => stopEdgeAtBarrier(startPosition + offset, rawPosition + offset, barriers, getReleasePercent) - offset);
  const stoppedOnPath = stoppedPositions.filter((position) => (direction > 0 ? position >= startPosition && position <= rawPosition : position <= startPosition && position >= rawPosition));

  if (stoppedOnPath.length === 0) {
    return rawPosition;
  }

  return direction > 0 ? Math.min(...stoppedOnPath) : Math.max(...stoppedOnPath);
}

function stopFrameSizeAtBarriers(rawSize: number, startPosition: number, startSize: number, barriers: number[], getReleasePercent: (barrier: number) => number) {
  if (rawSize === startSize) {
    return rawSize;
  }

  const direction = rawSize > startSize ? 1 : -1;
  const sizePoints = [
    {
      start: startPosition + startSize / 2,
      raw: startPosition + rawSize / 2,
      toSize: (stoppedPoint: number) => (stoppedPoint - startPosition) * 2
    },
    {
      start: startPosition + startSize,
      raw: startPosition + rawSize,
      toSize: (stoppedPoint: number) => stoppedPoint - startPosition
    }
  ];
  const stoppedSizes = sizePoints.map((point) => point.toSize(stopEdgeAtBarrier(point.start, point.raw, barriers, getReleasePercent)));
  const stoppedOnPath = stoppedSizes.filter((size) => (direction > 0 ? size >= startSize && size <= rawSize : size <= startSize && size >= rawSize));

  if (stoppedOnPath.length === 0) {
    return rawSize;
  }

  return direction > 0 ? Math.min(...stoppedOnPath) : Math.max(...stoppedOnPath);
}

function stopFrameStartResizeAtBarriers(
  rawPosition: number,
  startPosition: number,
  fixedEndPosition: number,
  barriers: number[],
  getReleasePercent: (barrier: number) => number
) {
  if (rawPosition === startPosition) {
    return rawPosition;
  }

  const direction = rawPosition > startPosition ? 1 : -1;
  const startSize = fixedEndPosition - startPosition;
  const rawSize = fixedEndPosition - rawPosition;
  const resizePoints = [
    {
      start: startPosition,
      raw: rawPosition,
      toPosition: (stoppedPoint: number) => stoppedPoint
    },
    {
      start: startPosition + startSize / 2,
      raw: rawPosition + rawSize / 2,
      toPosition: (stoppedPoint: number) => stoppedPoint * 2 - fixedEndPosition
    }
  ];
  const stoppedPositions = resizePoints.map((point) => point.toPosition(stopEdgeAtBarrier(point.start, point.raw, barriers, getReleasePercent)));
  const stoppedOnPath = stoppedPositions.filter((position) => (direction > 0 ? position >= startPosition && position <= rawPosition : position <= startPosition && position >= rawPosition));

  if (stoppedOnPath.length === 0) {
    return rawPosition;
  }

  return direction > 0 ? Math.min(...stoppedOnPath) : Math.max(...stoppedOnPath);
}

function getSlotVerticalBarrierRelease(barrier: number) {
  return barrier === 50 ? SLOT_SPREAD_CENTER_BARRIER_RELEASE_PERCENT : SLOT_PAGE_CENTER_BARRIER_RELEASE_PERCENT;
}

function getSlotPageCenterBarrierRelease() {
  return SLOT_PAGE_CENTER_BARRIER_RELEASE_PERCENT;
}

function getMovedSlotFrame(
  dragState: SlotFrameDragState,
  deltaX: number,
  deltaY: number,
  width: number,
  height: number,
  strongMagnetEnabled: boolean
): SlotFrame {
  const rawX = Math.min(100 - width, Math.max(0, dragState.startX + deltaX));
  const rawY = Math.min(100 - height, Math.max(0, dragState.startY + deltaY));

  if (!strongMagnetEnabled) {
    return { x: rawX, y: rawY, width, height };
  }

  const blockedX = stopFramePositionAtBarriers(rawX, dragState.startX, width, SLOT_VERTICAL_BARRIERS, getSlotVerticalBarrierRelease);
  const blockedY = stopFramePositionAtBarriers(rawY, dragState.startY, height, SLOT_HORIZONTAL_BARRIERS, getSlotPageCenterBarrierRelease);

  return {
    x: Math.min(100 - width, Math.max(0, blockedX)),
    y: Math.min(100 - height, Math.max(0, blockedY)),
    width,
    height
  };
}

function getResizedSlotAxis(
  startPosition: number,
  startSize: number,
  delta: number,
  edge: "start" | "end",
  barriers: number[],
  getReleasePercent: (barrier: number) => number,
  strongMagnetEnabled: boolean
) {
  if (edge === "start") {
    const fixedEndPosition = startPosition + startSize;
    const rawPosition = Math.min(fixedEndPosition - MIN_SLOT_FRAME_SIZE_PERCENT, Math.max(0, startPosition + delta));
    const blockedPosition = strongMagnetEnabled
      ? stopFrameStartResizeAtBarriers(rawPosition, startPosition, fixedEndPosition, barriers, getReleasePercent)
      : rawPosition;
    const position = Math.min(fixedEndPosition - MIN_SLOT_FRAME_SIZE_PERCENT, Math.max(0, blockedPosition));

    return {
      position,
      size: fixedEndPosition - position
    };
  }

  const rawSize = Math.min(100 - startPosition, Math.max(MIN_SLOT_FRAME_SIZE_PERCENT, startSize + delta));
  const blockedSize = strongMagnetEnabled
    ? stopFrameSizeAtBarriers(rawSize, startPosition, startSize, barriers, getReleasePercent)
    : rawSize;

  return {
    position: startPosition,
    size: Math.min(100 - startPosition, Math.max(MIN_SLOT_FRAME_SIZE_PERCENT, blockedSize))
  };
}

function getProportionallyResizedSlotFrame(dragState: SlotFrameDragState, deltaX: number, deltaY: number): SlotFrame {
  const horizontalDirection = dragState.resizeCorner === "top-left" || dragState.resizeCorner === "bottom-left" ? -1 : 1;
  const verticalDirection = dragState.resizeCorner === "top-left" || dragState.resizeCorner === "top-right" ? -1 : 1;
  const horizontalScaleDelta = (horizontalDirection * deltaX * 2) / Math.max(MIN_SLOT_FRAME_SIZE_PERCENT, dragState.startWidth);
  const verticalScaleDelta = (verticalDirection * deltaY * 2) / Math.max(MIN_SLOT_FRAME_SIZE_PERCENT, dragState.startHeight);
  const dominantScaleDelta = Math.abs(horizontalScaleDelta) >= Math.abs(verticalScaleDelta) ? horizontalScaleDelta : verticalScaleDelta;
  const centerX = dragState.startX + dragState.startWidth / 2;
  const centerY = dragState.startY + dragState.startHeight / 2;
  const minimumScale = Math.max(
    MIN_SLOT_FRAME_SIZE_PERCENT / dragState.startWidth,
    MIN_SLOT_FRAME_SIZE_PERCENT / dragState.startHeight
  );
  const maximumScale = Math.min(
    (Math.min(centerX, 100 - centerX) * 2) / dragState.startWidth,
    (Math.min(centerY, 100 - centerY) * 2) / dragState.startHeight
  );
  const scale = Math.min(maximumScale, Math.max(minimumScale, 1 + dominantScaleDelta));
  const width = dragState.startWidth * scale;
  const height = dragState.startHeight * scale;

  return {
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height
  };
}

function getResizedSlotFrame(
  dragState: SlotFrameDragState,
  deltaX: number,
  deltaY: number,
  resizeProportionally = false,
  strongMagnetEnabled = false
): SlotFrame {
  if (resizeProportionally) {
    return getProportionallyResizedSlotFrame(dragState, deltaX, deltaY);
  }

  const horizontalEdge = dragState.resizeCorner === "top-left" || dragState.resizeCorner === "bottom-left" ? "start" : "end";
  const verticalEdge = dragState.resizeCorner === "top-left" || dragState.resizeCorner === "top-right" ? "start" : "end";
  const horizontal = getResizedSlotAxis(
    dragState.startX,
    dragState.startWidth,
    deltaX,
    horizontalEdge,
    SLOT_VERTICAL_BARRIERS,
    getSlotVerticalBarrierRelease,
    strongMagnetEnabled
  );
  const vertical = getResizedSlotAxis(
    dragState.startY,
    dragState.startHeight,
    deltaY,
    verticalEdge,
    SLOT_HORIZONTAL_BARRIERS,
    getSlotPageCenterBarrierRelease,
    strongMagnetEnabled
  );

  return {
    x: horizontal.position,
    y: vertical.position,
    width: horizontal.size,
    height: vertical.size
  };
}

function getFrameAxisPoints(position: number, size: number) {
  return [position, position + size / 2, position + size];
}

function getSlotSnapTargetPoints(frames: SlotFrame[], axis: "horizontal" | "vertical") {
  const points = frames.flatMap((frame) =>
    axis === "horizontal" ? getFrameAxisPoints(frame.x, frame.width) : getFrameAxisPoints(frame.y, frame.height)
  );

  return [...new Set(points.map((point) => Number(point.toFixed(6))))];
}

function findClosestMovedAxisSnap({
  sourcePoints,
  targetPoints,
  tolerance,
  position,
  maximumPosition
}: {
  sourcePoints: number[];
  targetPoints: number[];
  tolerance: number;
  position: number;
  maximumPosition: number;
}) {
  let closest: { distance: number; offset: number; guide: number } | null = null;

  for (const sourcePoint of sourcePoints) {
    for (const targetPoint of targetPoints) {
      const offset = targetPoint - sourcePoint;
      const distance = Math.abs(offset);
      const nextPosition = position + offset;

      if (distance > tolerance || nextPosition < -SLOT_BARRIER_EPSILON || nextPosition > maximumPosition + SLOT_BARRIER_EPSILON) {
        continue;
      }

      if (!closest || distance < closest.distance) {
        closest = { distance, offset, guide: targetPoint };
      }
    }
  }

  return closest;
}

function snapMovedSlotFrame(frame: SlotFrame, dragState: SlotFrameDragState) {
  const verticalTargets = getSlotSnapTargetPoints(dragState.snapTargetFrames, "horizontal");
  const horizontalTargets = getSlotSnapTargetPoints(dragState.snapTargetFrames, "vertical");
  const horizontalSnap = findClosestMovedAxisSnap({
    sourcePoints: getFrameAxisPoints(frame.x, frame.width),
    targetPoints: verticalTargets,
    tolerance: dragState.snapToleranceX,
    position: frame.x,
    maximumPosition: 100 - frame.width
  });
  const verticalSnap = findClosestMovedAxisSnap({
    sourcePoints: getFrameAxisPoints(frame.y, frame.height),
    targetPoints: horizontalTargets,
    tolerance: dragState.snapToleranceY,
    position: frame.y,
    maximumPosition: 100 - frame.height
  });

  return {
    frame: {
      ...frame,
      x: horizontalSnap ? frame.x + horizontalSnap.offset : frame.x,
      y: verticalSnap ? frame.y + verticalSnap.offset : frame.y
    },
    guides: {
      vertical: horizontalSnap ? [horizontalSnap.guide] : [],
      horizontal: verticalSnap ? [verticalSnap.guide] : []
    }
  };
}

function findClosestResizeTarget(value: number, targets: number[], tolerance: number, isValid: (target: number) => boolean) {
  let closest: { distance: number; target: number } | null = null;

  for (const target of targets) {
    const distance = Math.abs(target - value);

    if (distance > tolerance || !isValid(target)) {
      continue;
    }

    if (!closest || distance < closest.distance) {
      closest = { distance, target };
    }
  }

  return closest?.target ?? null;
}

function snapFreelyResizedSlotFrame(frame: SlotFrame, dragState: SlotFrameDragState) {
  const verticalTargets = getSlotSnapTargetPoints(dragState.snapTargetFrames, "horizontal");
  const horizontalTargets = getSlotSnapTargetPoints(dragState.snapTargetFrames, "vertical");
  const resizesFromLeft = dragState.resizeCorner === "top-left" || dragState.resizeCorner === "bottom-left";
  const resizesFromTop = dragState.resizeCorner === "top-left" || dragState.resizeCorner === "top-right";
  const fixedRight = frame.x + frame.width;
  const fixedBottom = frame.y + frame.height;
  const horizontalEdge = resizesFromLeft ? frame.x : fixedRight;
  const verticalEdge = resizesFromTop ? frame.y : fixedBottom;
  const snappedHorizontalEdge = findClosestResizeTarget(
    horizontalEdge,
    verticalTargets,
    dragState.snapToleranceX,
    (target) => (resizesFromLeft ? target >= 0 && target <= fixedRight - MIN_SLOT_FRAME_SIZE_PERCENT : target >= frame.x + MIN_SLOT_FRAME_SIZE_PERCENT && target <= 100)
  );
  const snappedVerticalEdge = findClosestResizeTarget(
    verticalEdge,
    horizontalTargets,
    dragState.snapToleranceY,
    (target) => (resizesFromTop ? target >= 0 && target <= fixedBottom - MIN_SLOT_FRAME_SIZE_PERCENT : target >= frame.y + MIN_SLOT_FRAME_SIZE_PERCENT && target <= 100)
  );
  const nextFrame = { ...frame };

  if (snappedHorizontalEdge !== null) {
    if (resizesFromLeft) {
      nextFrame.x = snappedHorizontalEdge;
      nextFrame.width = fixedRight - snappedHorizontalEdge;
    } else {
      nextFrame.width = snappedHorizontalEdge - frame.x;
    }
  }

  if (snappedVerticalEdge !== null) {
    if (resizesFromTop) {
      nextFrame.y = snappedVerticalEdge;
      nextFrame.height = fixedBottom - snappedVerticalEdge;
    } else {
      nextFrame.height = snappedVerticalEdge - frame.y;
    }
  }

  return {
    frame: nextFrame,
    guides: {
      vertical: snappedHorizontalEdge === null ? [] : [snappedHorizontalEdge],
      horizontal: snappedVerticalEdge === null ? [] : [snappedVerticalEdge]
    }
  };
}

function snapProportionallyResizedSlotFrame(frame: SlotFrame, dragState: SlotFrameDragState) {
  const centerX = dragState.startX + dragState.startWidth / 2;
  const centerY = dragState.startY + dragState.startHeight / 2;
  const verticalTargets = getSlotSnapTargetPoints(dragState.snapTargetFrames, "horizontal");
  const horizontalTargets = getSlotSnapTargetPoints(dragState.snapTargetFrames, "vertical");
  const candidates: Array<{ distance: number; scale: number; axis: "horizontal" | "vertical"; guide: number }> = [];

  for (const target of verticalTargets) {
    const sourceEdge = target < centerX ? frame.x : frame.x + frame.width;
    const distance = Math.abs(target - sourceEdge);
    const scale = (Math.abs(target - centerX) * 2) / dragState.startWidth;

    if (distance <= dragState.snapToleranceX) {
      candidates.push({ distance, scale, axis: "vertical", guide: target });
    }
  }

  for (const target of horizontalTargets) {
    const sourceEdge = target < centerY ? frame.y : frame.y + frame.height;
    const distance = Math.abs(target - sourceEdge);
    const scale = (Math.abs(target - centerY) * 2) / dragState.startHeight;

    if (distance <= dragState.snapToleranceY) {
      candidates.push({ distance, scale, axis: "horizontal", guide: target });
    }
  }

  const snappedCandidate = candidates
    .map((candidate) => {
      const width = dragState.startWidth * candidate.scale;
      const height = dragState.startHeight * candidate.scale;
      const candidateFrame = {
        x: centerX - width / 2,
        y: centerY - height / 2,
        width,
        height
      };
      const isValid =
        width >= MIN_SLOT_FRAME_SIZE_PERCENT &&
        height >= MIN_SLOT_FRAME_SIZE_PERCENT &&
        candidateFrame.x >= 0 &&
        candidateFrame.y >= 0 &&
        candidateFrame.x + width <= 100 &&
        candidateFrame.y + height <= 100;

      return isValid ? { ...candidate, frame: candidateFrame } : null;
    })
    .filter((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate))
    .sort((left, right) => left.distance - right.distance)[0];

  if (!snappedCandidate) {
    return { frame, guides: EMPTY_SLOT_ALIGNMENT_GUIDES };
  }

  return {
    frame: snappedCandidate.frame,
    guides: {
      vertical: snappedCandidate.axis === "vertical" ? [snappedCandidate.guide] : [],
      horizontal: snappedCandidate.axis === "horizontal" ? [snappedCandidate.guide] : []
    }
  };
}

function snapSlotFrame(frame: SlotFrame, dragState: SlotFrameDragState, resizeProportionally: boolean) {
  if (dragState.snapTargetFrames.length === 0) {
    return { frame, guides: EMPTY_SLOT_ALIGNMENT_GUIDES };
  }

  if (dragState.mode === "move") {
    return snapMovedSlotFrame(frame, dragState);
  }

  return resizeProportionally
    ? snapProportionallyResizedSlotFrame(frame, dragState)
    : snapFreelyResizedSlotFrame(frame, dragState);
}

function getSlotDistanceGuides(frame: SlotFrame, targetFrames: SlotFrame[]): SlotDistanceGuide[] {
  const horizontalCandidates: SlotDistanceGuide[] = [];
  const verticalCandidates: SlotDistanceGuide[] = [];
  const frameRight = frame.x + frame.width;
  const frameBottom = frame.y + frame.height;

  for (const target of targetFrames) {
    const targetRight = target.x + target.width;
    const targetBottom = target.y + target.height;
    const verticalOverlapStart = Math.max(frame.y, target.y);
    const verticalOverlapEnd = Math.min(frameBottom, targetBottom);
    const horizontalOverlapStart = Math.max(frame.x, target.x);
    const horizontalOverlapEnd = Math.min(frameRight, targetRight);

    if (verticalOverlapEnd - verticalOverlapStart > SLOT_BARRIER_EPSILON) {
      const crossPosition = (verticalOverlapStart + verticalOverlapEnd) / 2;

      if (frameRight < target.x - SLOT_BARRIER_EPSILON) {
        horizontalCandidates.push({
          axis: "horizontal",
          start: frameRight,
          end: target.x,
          crossPosition,
          distancePx: Math.round(((target.x - frameRight) / 100) * ALBUM_DESIGN_EXPORT_WIDTH)
        });
      } else if (targetRight < frame.x - SLOT_BARRIER_EPSILON) {
        horizontalCandidates.push({
          axis: "horizontal",
          start: targetRight,
          end: frame.x,
          crossPosition,
          distancePx: Math.round(((frame.x - targetRight) / 100) * ALBUM_DESIGN_EXPORT_WIDTH)
        });
      }
    }

    if (horizontalOverlapEnd - horizontalOverlapStart > SLOT_BARRIER_EPSILON) {
      const crossPosition = (horizontalOverlapStart + horizontalOverlapEnd) / 2;

      if (frameBottom < target.y - SLOT_BARRIER_EPSILON) {
        verticalCandidates.push({
          axis: "vertical",
          start: frameBottom,
          end: target.y,
          crossPosition,
          distancePx: Math.round(((target.y - frameBottom) / 100) * ALBUM_DESIGN_EXPORT_HEIGHT)
        });
      } else if (targetBottom < frame.y - SLOT_BARRIER_EPSILON) {
        verticalCandidates.push({
          axis: "vertical",
          start: targetBottom,
          end: frame.y,
          crossPosition,
          distancePx: Math.round(((frame.y - targetBottom) / 100) * ALBUM_DESIGN_EXPORT_HEIGHT)
        });
      }
    }
  }

  const closestHorizontal = horizontalCandidates.sort((left, right) => left.end - left.start - (right.end - right.start))[0];
  const closestVertical = verticalCandidates.sort((left, right) => left.end - left.start - (right.end - right.start))[0];

  return [closestHorizontal, closestVertical].filter((guide): guide is SlotDistanceGuide => Boolean(guide));
}

function rangesOverlap(startA: number, endA: number, startB: number, endB: number) {
  return Math.min(endA, endB) - Math.max(startA, startB) > SLOT_BARRIER_EPSILON;
}

function getNearestSlotPairs(frames: Record<number, SlotFrame>, axis: "horizontal" | "vertical") {
  const entries = Object.entries(frames).map(([slotIndex, frame]) => ({ slotIndex: Number(slotIndex), frame }));
  const pairs = new Map<string, { before: number; after: number }>();

  for (const source of entries) {
    const sourceCenter = axis === "horizontal"
      ? source.frame.x + source.frame.width / 2
      : source.frame.y + source.frame.height / 2;
    const candidates = entries
      .filter((target) => {
        if (source.slotIndex === target.slotIndex) {
          return false;
        }

        const targetCenter = axis === "horizontal"
          ? target.frame.x + target.frame.width / 2
          : target.frame.y + target.frame.height / 2;
        const overlapsPerpendicularAxis = axis === "horizontal"
          ? rangesOverlap(source.frame.y, source.frame.y + source.frame.height, target.frame.y, target.frame.y + target.frame.height)
          : rangesOverlap(source.frame.x, source.frame.x + source.frame.width, target.frame.x, target.frame.x + target.frame.width);

        return overlapsPerpendicularAxis && targetCenter > sourceCenter + SLOT_BARRIER_EPSILON;
      })
      .map((target) => ({
        target,
        distance: (axis === "horizontal" ? target.frame.x + target.frame.width / 2 : target.frame.y + target.frame.height / 2) - sourceCenter
      }));

    if (candidates.length === 0) {
      continue;
    }

    const nearestDistance = Math.min(...candidates.map((candidate) => candidate.distance));

    for (const candidate of candidates.filter((item) => Math.abs(item.distance - nearestDistance) <= SLOT_BARRIER_EPSILON)) {
      const key = `${source.slotIndex}-${candidate.target.slotIndex}`;
      pairs.set(key, { before: source.slotIndex, after: candidate.target.slotIndex });
    }
  }

  return [...pairs.values()];
}

function applyUniformSlotGap(frames: Record<number, SlotFrame>, gapPx: number, slotInsetPx: number) {
  const frameGapPx = gapPx - slotInsetPx * 2;
  const adjustedFrameGapPx = slotInsetPx > 0 && Math.abs(frameGapPx) < 0.25 ? 0.25 : frameGapPx;
  const horizontalGap = (adjustedFrameGapPx / ALBUM_DESIGN_EXPORT_WIDTH) * 100;
  const verticalGap = (adjustedFrameGapPx / ALBUM_DESIGN_EXPORT_HEIGHT) * 100;
  const edgeUpdates = Object.fromEntries(
    Object.keys(frames).map((slotIndex) => [Number(slotIndex), { left: [] as number[], right: [] as number[], top: [] as number[], bottom: [] as number[] }])
  );

  for (const pair of getNearestSlotPairs(frames, "horizontal")) {
    const before = frames[pair.before];
    const after = frames[pair.after];
    const midpoint = (before.x + before.width + after.x) / 2;
    edgeUpdates[pair.before].right.push(midpoint - horizontalGap / 2);
    edgeUpdates[pair.after].left.push(midpoint + horizontalGap / 2);
  }

  for (const pair of getNearestSlotPairs(frames, "vertical")) {
    const before = frames[pair.before];
    const after = frames[pair.after];
    const midpoint = (before.y + before.height + after.y) / 2;
    edgeUpdates[pair.before].bottom.push(midpoint - verticalGap / 2);
    edgeUpdates[pair.after].top.push(midpoint + verticalGap / 2);
  }

  return Object.fromEntries(
    Object.entries(frames).map(([slotIndex, frame]) => {
      const updates = edgeUpdates[Number(slotIndex)];
      const average = (values: number[], fallback: number) =>
        values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : fallback;
      const left = average(updates.left, frame.x);
      const right = average(updates.right, frame.x + frame.width);
      const top = average(updates.top, frame.y);
      const bottom = average(updates.bottom, frame.y + frame.height);

      if (right - left < MIN_SLOT_FRAME_SIZE_PERCENT || bottom - top < MIN_SLOT_FRAME_SIZE_PERCENT) {
        return [Number(slotIndex), frame];
      }

      return [
        Number(slotIndex),
        {
          x: left,
          y: top,
          width: right - left,
          height: bottom - top
        }
      ];
    })
  ) as Record<number, SlotFrame>;
}

function getSlotGapSummary(frames: Record<number, SlotFrame>, slotInsetPx: number, usesCustomGap = false, gapAtSpine = false) {
  const horizontalGaps = getNearestSlotPairs(frames, "horizontal").map((pair) => {
    const before = frames[pair.before];
    const after = frames[pair.after];
    const beforeInsets = usesCustomGap ? getAlbumSlotCustomGapInsetsPx(before, slotInsetPx) : getAlbumSlotEdgeInsetsPx(before, slotInsetPx, gapAtSpine);
    const afterInsets = usesCustomGap ? getAlbumSlotCustomGapInsetsPx(after, slotInsetPx) : getAlbumSlotEdgeInsetsPx(after, slotInsetPx, gapAtSpine);
    return ((after.x - before.x - before.width) / 100) * ALBUM_DESIGN_EXPORT_WIDTH + beforeInsets.right + afterInsets.left;
  });
  const verticalGaps = getNearestSlotPairs(frames, "vertical").map((pair) => {
    const before = frames[pair.before];
    const after = frames[pair.after];
    const beforeInsets = usesCustomGap ? getAlbumSlotCustomGapInsetsPx(before, slotInsetPx) : getAlbumSlotEdgeInsetsPx(before, slotInsetPx, gapAtSpine);
    const afterInsets = usesCustomGap ? getAlbumSlotCustomGapInsetsPx(after, slotInsetPx) : getAlbumSlotEdgeInsetsPx(after, slotInsetPx, gapAtSpine);
    return ((after.y - before.y - before.height) / 100) * ALBUM_DESIGN_EXPORT_HEIGHT + beforeInsets.bottom + afterInsets.top;
  });
  const gaps = [...horizontalGaps, ...verticalGaps].map((gap) => Math.max(0, Math.round(gap)));

  if (gaps.length === 0) {
    return { label: "nincs köztes hézag", value: 0, isUniform: true };
  }

  const minimum = Math.min(...gaps);
  const maximum = Math.max(...gaps);
  const value = Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length);

  if (maximum - minimum <= 1) {
    return { label: `${value} px`, value, isUniform: true };
  }

  return { label: `vegyes · ${minimum}–${maximum} px`, value, isUniform: false };
}

export function AlbumSpreadSlotEditor({
  spread,
  draftItems,
  onDraftItemsChange,
  draftSlotFrames = {},
  onDraftSlotFramesChange,
  selectedSlotIndex,
  onSelectedSlotIndexChange,
  onSlotPhotoFocusRequest,
  onFocusSpread,
  onPhotoDropToSlot,
  textItems = [],
  selectedTextItemId = null,
  onSelectedTextItemIdChange,
  onTextItemsChange,
  isTextToolActive = false,
  onActivateTextTool,
  onCreateTextItem,
  strongMagnetEnabled = false,
  onStrongMagnetEnabledChange,
  isActive = true,
  canvasZoom = 1,
  slotGapPx = spread.slotGapPx ?? null,
  onSlotGapPxChange,
  hasChanges,
}: {
  spread: EditableSpread;
  draftItems: SpreadItem[];
  onDraftItemsChange: (updater: (items: SpreadItem[]) => SpreadItem[]) => void;
  draftSlotFrames?: Record<number, SlotFrame>;
  onDraftSlotFramesChange?: (updater: (frames: Record<number, SlotFrame>) => Record<number, SlotFrame>) => void;
  selectedSlotIndex: number;
  onSelectedSlotIndexChange: (slotIndex: number) => void;
  onSlotPhotoFocusRequest?: (slotIndex: number) => void;
  onFocusSpread?: () => void;
  onPhotoDropToSlot?: (slotIndex: number, photoId: string) => void;
  textItems?: SpreadTextItem[];
  selectedTextItemId?: string | null;
  onSelectedTextItemIdChange?: (textItemId: string | null) => void;
  onTextItemsChange?: (updater: (items: SpreadTextItem[]) => SpreadTextItem[]) => void;
  isTextToolActive?: boolean;
  onActivateTextTool?: () => void;
  onCreateTextItem?: (position: { x: number; y: number }) => void;
  strongMagnetEnabled?: boolean;
  onStrongMagnetEnabledChange?: (enabled: boolean) => void;
  isActive?: boolean;
  canvasZoom?: number;
  slotGapPx?: number | null;
  onSlotGapPxChange?: (gapPx: number | null) => void;
  hasChanges: boolean;
}) {
  const orderedItems = useMemo(() => [...spread.items].sort((left, right) => left.slotIndex - right.slotIndex), [spread.items]);
  const template = getAlbumLayoutTemplate(spread.layoutKey);
  const cropDragStateRef = useRef<CropDragState | null>(null);
  const textDragStateRef = useRef<TextDragState | null>(null);
  const textAreaRefs = useRef(new Map<string, HTMLTextAreaElement>());
  const slotFrameDragStateRef = useRef<SlotFrameDragState | null>(null);
  const pendingSlotFrameUndoRef = useRef<SlotFrameUndoState | null>(null);
  const slotFrameChangedRef = useRef(false);
  const optionResizeModifierRef = useRef(false);
  const slotFramePointerMoveHandlerRef = useRef<((event: globalThis.PointerEvent) => void) | null>(null);
  const slotFramePointerUpHandlerRef = useRef<((event: globalThis.PointerEvent) => void) | null>(null);
  const [dragOverSlotIndex, setDragOverSlotIndex] = useState<number | null>(null);
  const [slotAlignmentGuides, setSlotAlignmentGuides] = useState<SlotAlignmentGuides>(EMPTY_SLOT_ALIGNMENT_GUIDES);
  const [slotDistanceGuides, setSlotDistanceGuides] = useState<SlotDistanceGuide[]>([]);
  const [lastSlotFrameUndo, setLastSlotFrameUndo] = useState<SlotFrameUndoState | null>(null);
  const [selectedSlotIndices, setSelectedSlotIndices] = useState<number[]>([selectedSlotIndex]);
  const [groupPaddingPx, setGroupPaddingPx] = useState(slotGapPx ?? 0);
  const selectedItem = draftItems.find((item) => item.slotIndex === selectedSlotIndex) ?? null;
  const slotInset = getAlbumLayoutPreviewSlotInsetPx(spread.layoutKey);
  const exportSlotInset = getAlbumLayoutExportSlotInsetPx(spread.layoutKey);
  const gapAtSpine = getAlbumLayoutGapAtSpine(spread.layoutKey);
  const allSlotFrames = Object.fromEntries(
    template.slots.map((_, slotIndex) => [
      slotIndex,
      getSlotFrame(slotIndex, draftItems.find((item) => item.slotIndex === slotIndex))
    ])
  ) as Record<number, SlotFrame>;
  const currentSlotGap = getSlotGapSummary(
    allSlotFrames,
    slotGapPx ?? exportSlotInset,
    slotGapPx !== null,
    gapAtSpine
  );

  useEffect(() => {
    if (!template.slots[selectedSlotIndex]) {
      onSelectedSlotIndexChange(0);
    }
  }, [onSelectedSlotIndexChange, selectedSlotIndex, template.slots]);

  useEffect(() => {
    setSelectedSlotIndices((current) => {
      const validSelection = current.filter((slotIndex) => Boolean(template.slots[slotIndex]));

      if (validSelection.includes(selectedSlotIndex)) {
        return validSelection;
      }

      return [selectedSlotIndex];
    });
  }, [selectedSlotIndex, template.slots]);

  useEffect(() => {
    if (selectedSlotIndices.length < 2) {
      return;
    }

    const selectedFrames = Object.fromEntries(
      selectedSlotIndices.map((slotIndex) => {
        const item = draftItems.find((candidate) => candidate.slotIndex === slotIndex);
        const templateSlot = template.slots[slotIndex] ?? { x: 0, y: 0, width: 100, height: 100 };
        return [slotIndex, draftSlotFrames[slotIndex] ?? item ?? templateSlot];
      })
    ) as Record<number, SlotFrame>;
    const gap = getSlotGapSummary(selectedFrames, slotGapPx ?? exportSlotInset, slotGapPx !== null, gapAtSpine);

    if (gap.isUniform) {
      setGroupPaddingPx(gap.value);
    }
  }, [draftItems, draftSlotFrames, exportSlotInset, gapAtSpine, selectedSlotIndices, slotGapPx, template.slots]);

  useEffect(() => {
    if (!isTextToolActive || !selectedTextItemId) {
      return;
    }

    const textArea = textAreaRefs.current.get(selectedTextItemId);

    if (!textArea) {
      return;
    }

    textArea.focus();
    textArea.setSelectionRange(textArea.value.length, textArea.value.length);
  }, [isTextToolActive, selectedTextItemId]);

  const selectedTextItem = textItems.find((item) => item.id === selectedTextItemId) ?? null;

  useEffect(() => {
    if (!selectedTextItem) {
      return;
    }

    const frame = window.requestAnimationFrame(() => fitTextItemToContent(selectedTextItem.id));

    return () => window.cancelAnimationFrame(frame);
  }, [selectedTextItem?.color, selectedTextItem?.fontFamily, selectedTextItem?.fontSize, selectedTextItem?.id, selectedTextItem?.lineHeight, selectedTextItem?.text]);

  useEffect(() => {
    function isOptionKey(event: globalThis.KeyboardEvent) {
      return event.key === "Alt" || event.code === "AltLeft" || event.code === "AltRight";
    }

    function handleOptionKeyDown(event: globalThis.KeyboardEvent) {
      if (isOptionKey(event)) {
        optionResizeModifierRef.current = true;
      }
    }

    function handleOptionKeyUp(event: globalThis.KeyboardEvent) {
      if (isOptionKey(event)) {
        optionResizeModifierRef.current = false;
      }
    }

    function resetOptionKey() {
      optionResizeModifierRef.current = false;
    }

    window.addEventListener("keydown", handleOptionKeyDown, true);
    window.addEventListener("keyup", handleOptionKeyUp, true);
    window.addEventListener("blur", resetOptionKey);

    return () => {
      window.removeEventListener("keydown", handleOptionKeyDown, true);
      window.removeEventListener("keyup", handleOptionKeyUp, true);
      window.removeEventListener("blur", resetOptionKey);

      if (slotFramePointerMoveHandlerRef.current) {
        window.removeEventListener("pointermove", slotFramePointerMoveHandlerRef.current);
      }

      if (slotFramePointerUpHandlerRef.current) {
        window.removeEventListener("pointerup", slotFramePointerUpHandlerRef.current);
        window.removeEventListener("pointercancel", slotFramePointerUpHandlerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function handleSlotNudge(event: globalThis.KeyboardEvent) {
      if (!isActive || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        return;
      }

      const target = event.target as HTMLElement | null;

      if (target?.closest("input, textarea, select, [contenteditable='true']")) {
        return;
      }

      event.preventDefault();
      const pixelStep = event.shiftKey ? 10 : 1;
      const deltaX = event.key === "ArrowLeft"
        ? -(pixelStep / ALBUM_DESIGN_EXPORT_WIDTH) * 100
        : event.key === "ArrowRight"
          ? (pixelStep / ALBUM_DESIGN_EXPORT_WIDTH) * 100
          : 0;
      const deltaY = event.key === "ArrowUp"
        ? -(pixelStep / ALBUM_DESIGN_EXPORT_HEIGHT) * 100
        : event.key === "ArrowDown"
          ? (pixelStep / ALBUM_DESIGN_EXPORT_HEIGHT) * 100
          : 0;
      nudgeSelectedSlots(deltaX, deltaY);
    }

    window.addEventListener("keydown", handleSlotNudge);
    return () => window.removeEventListener("keydown", handleSlotNudge);
  });

  function selectSlot(slotIndex: number, additive = false, revealPhoto = false) {
    onFocusSpread?.();

    if (!additive) {
      setSelectedSlotIndices([slotIndex]);
      onSelectedSlotIndexChange(slotIndex);
      if (revealPhoto) {
        onSlotPhotoFocusRequest?.(slotIndex);
      }
      return;
    }

    if (selectedSlotIndices.includes(slotIndex)) {
      if (selectedSlotIndices.length === 1) {
        if (revealPhoto) {
          onSlotPhotoFocusRequest?.(slotIndex);
        }
        return;
      }

      const nextSelection = selectedSlotIndices.filter((selectedIndex) => selectedIndex !== slotIndex);
      setSelectedSlotIndices(nextSelection);
      const nextPrimarySlotIndex = nextSelection[nextSelection.length - 1];
      onSelectedSlotIndexChange(nextPrimarySlotIndex);
      if (revealPhoto) {
        onSlotPhotoFocusRequest?.(nextPrimarySlotIndex);
      }
      return;
    }

    setSelectedSlotIndices([...selectedSlotIndices, slotIndex]);
    onSelectedSlotIndexChange(slotIndex);
    if (revealPhoto) {
      onSlotPhotoFocusRequest?.(slotIndex);
    }
  }

  function selectSlotFromPointer(slotIndex: number, event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) {
    selectSlot(slotIndex, event.shiftKey || event.metaKey || event.ctrlKey, true);
  }

  function selectAllSlots() {
    const allSlotIndices = template.slots.map((_, slotIndex) => slotIndex);
    onFocusSpread?.();
    setSelectedSlotIndices(allSlotIndices);

    if (allSlotIndices.length > 0) {
      onSelectedSlotIndexChange(allSlotIndices[allSlotIndices.length - 1]);
    }
  }

  function getSlotFrame(slotIndex: number, item?: SpreadItem | null): SlotFrame {
    const templateSlot = template.slots[slotIndex] ?? { x: 0, y: 0, width: 100, height: 100 };

    return draftSlotFrames[slotIndex] ?? item ?? templateSlot;
  }

  function getSelectedSlotFrames() {
    return Object.fromEntries(
      selectedSlotIndices.map((slotIndex) => {
        const item = draftItems.find((candidate) => candidate.slotIndex === slotIndex);
        return [slotIndex, getSlotFrame(slotIndex, item)];
      })
    ) as Record<number, SlotFrame>;
  }

  function getPreviewSlotInsets(frame: SlotFrame) {
    return slotGapPx === null
      ? getAlbumSlotEdgeInsetsPx(frame, slotInset, gapAtSpine)
      : getAlbumSlotCustomGapInsetsPx(frame, slotGapPx);
  }

  function applySelectedSlotFrames(nextFrames: Record<number, SlotFrame>, previousFrames: Record<number, SlotFrame>) {
    setLastSlotFrameUndo({ frames: previousFrames, slotGapPx });
    setSlotAlignmentGuides(EMPTY_SLOT_ALIGNMENT_GUIDES);
    setSlotDistanceGuides([]);
    onDraftItemsChange((items) =>
      items.map((item) => {
        const frame = nextFrames[item.slotIndex];

        return frame ? { ...item, ...frame } : item;
      })
    );
    onDraftSlotFramesChange?.((frames) => ({ ...frames, ...nextFrames }));
  }

  function applySelectedSlotPadding() {
    if (selectedSlotIndices.length !== template.slots.length) {
      return;
    }

    const previousFrames = allSlotFrames;
    const padding = Math.min(1000, Math.max(0, Number.isFinite(groupPaddingPx) ? groupPaddingPx : 0));
    const nextFrames = applyUniformSlotGap(previousFrames, 0, 0);
    setGroupPaddingPx(padding);
    onSlotGapPxChange?.(padding);
    applySelectedSlotFrames(nextFrames, previousFrames);
  }

  function centerSelectedSlotGroup(axis: "horizontal" | "vertical") {
    if (selectedSlotIndices.length < 2) {
      return;
    }

    const previousFrames = getSelectedSlotFrames();
    const frames = Object.values(previousFrames);
    const minimum = Math.min(...frames.map((frame) => (axis === "horizontal" ? frame.x : frame.y)));
    const maximum = Math.max(
      ...frames.map((frame) => (axis === "horizontal" ? frame.x + frame.width : frame.y + frame.height))
    );
    const delta = 50 - (minimum + maximum) / 2;

    if (Math.abs(delta) <= SLOT_BARRIER_EPSILON) {
      return;
    }

    const nextFrames = Object.fromEntries(
      Object.entries(previousFrames).map(([slotIndex, frame]) => [
        Number(slotIndex),
        axis === "horizontal" ? { ...frame, x: frame.x + delta } : { ...frame, y: frame.y + delta }
      ])
    ) as Record<number, SlotFrame>;
    applySelectedSlotFrames(nextFrames, previousFrames);
  }

  function nudgeSelectedSlots(deltaX: number, deltaY: number) {
    const selectedFrames = getSelectedSlotFrames();
    const frames = Object.values(selectedFrames);

    if (frames.length === 0) {
      return;
    }

    const minimumDeltaX = Math.max(...frames.map((frame) => -frame.x));
    const maximumDeltaX = Math.min(...frames.map((frame) => 100 - frame.x - frame.width));
    const minimumDeltaY = Math.max(...frames.map((frame) => -frame.y));
    const maximumDeltaY = Math.min(...frames.map((frame) => 100 - frame.y - frame.height));
    const appliedDeltaX = Math.min(maximumDeltaX, Math.max(minimumDeltaX, deltaX));
    const appliedDeltaY = Math.min(maximumDeltaY, Math.max(minimumDeltaY, deltaY));

    if (Math.abs(appliedDeltaX) <= SLOT_BARRIER_EPSILON && Math.abs(appliedDeltaY) <= SLOT_BARRIER_EPSILON) {
      return;
    }

    setLastSlotFrameUndo({ frames: selectedFrames });
    setSlotAlignmentGuides(EMPTY_SLOT_ALIGNMENT_GUIDES);
    setSlotDistanceGuides([]);
    onDraftItemsChange((items) =>
      items.map((item) => {
        const frame = selectedFrames[item.slotIndex];

        return frame
          ? {
              ...item,
              x: frame.x + appliedDeltaX,
              y: frame.y + appliedDeltaY
            }
          : item;
      })
    );
    onDraftSlotFramesChange?.((currentFrames) => {
      const movedFrames = Object.fromEntries(
        Object.entries(selectedFrames).map(([slotIndex, frame]) => [
          Number(slotIndex),
          {
            ...frame,
            x: frame.x + appliedDeltaX,
            y: frame.y + appliedDeltaY
          }
        ])
      );

      return { ...currentFrames, ...movedFrames };
    });
  }

  function getSlotPixelSize(frame: SlotFrame) {
    const exportInset = getAlbumLayoutExportSlotInsetPx(spread.layoutKey);
    const edgeInsets = getAlbumSlotEdgeInsetsPx(frame, exportInset, gapAtSpine);

    return {
      width: Math.max(1, Math.round((frame.width / 100) * ALBUM_DESIGN_EXPORT_WIDTH) - edgeInsets.left - edgeInsets.right),
      height: Math.max(1, Math.round((frame.height / 100) * ALBUM_DESIGN_EXPORT_HEIGHT) - edgeInsets.top - edgeInsets.bottom)
    };
  }

  function beginCropDrag(event: PointerEvent<HTMLElement>, item: SpreadItem) {
    if (event.button !== 0) {
      return;
    }

    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const image = event.currentTarget.querySelector("img");
    if (!image?.naturalWidth || !image.naturalHeight) return;
    const scale = albumPhotoScale(image.naturalWidth, image.naturalHeight, bounds.width, bounds.height, item.photoZoom);
    selectSlot(item.slotIndex);
    cropDragStateRef.current = {
      slotIndex: item.slotIndex,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCropX: clampCropPosition(item.cropX),
      startCropY: clampCropPosition(item.cropY),
      width: Math.max(0, image.naturalWidth * scale - bounds.width),
      height: Math.max(0, image.naturalHeight * scale - bounds.height)
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function updateCropDrag(event: PointerEvent<HTMLElement>) {
    const dragState = cropDragStateRef.current;

    if (!dragState) {
      return;
    }

    event.preventDefault();
    const deltaXPercent = dragState.width >= 1 ? ((event.clientX - dragState.startClientX) / dragState.width) * 100 : 0;
    const deltaYPercent = dragState.height >= 1 ? ((event.clientY - dragState.startClientY) / dragState.height) * 100 : 0;
    const cropX = clampCropPosition(dragState.startCropX - deltaXPercent);
    const cropY = clampCropPosition(dragState.startCropY - deltaYPercent);

    onDraftItemsChange((items) =>
      items.map((item) =>
        item.slotIndex === dragState.slotIndex
          ? {
              ...item,
              cropX,
              cropY
            }
          : item
      )
    );
  }

  function endCropDrag(event: PointerEvent<HTMLElement>) {
    cropDragStateRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function selectTextItem(textItemId: string) {
    onFocusSpread?.();
    onSelectedTextItemIdChange?.(textItemId);
  }

  function updateTextItem(textItemId: string, patch: Partial<SpreadTextItem>) {
    onTextItemsChange?.((items) =>
      items.map((item) =>
        item.id === textItemId
          ? {
              ...item,
              ...patch
            }
          : item
      )
    );
  }

  function fitTextItemToContent(textItemId: string) {
    const textArea = textAreaRefs.current.get(textItemId);
    const item = textItems.find((candidate) => candidate.id === textItemId);
    const canvas = textArea?.closest("[data-album-spread-canvas]");

    if (!textArea || !item || !canvas || !onTextItemsChange) {
      return;
    }

    const canvasWidth = Math.max(1, canvas.clientWidth);
    const canvasHeight = Math.max(1, canvas.clientHeight);
    const computedStyle = window.getComputedStyle(textArea);
    const measurementCanvas = document.createElement("canvas");
    const context = measurementCanvas.getContext("2d");

    if (!context) {
      return;
    }

    context.font = `${computedStyle.fontWeight} ${computedStyle.fontSize} ${computedStyle.fontFamily}`;
    const lines = (item.text || " ").replace(/\r\n/g, "\n").split("\n");
    const paddingX = Number.parseFloat(computedStyle.paddingLeft) + Number.parseFloat(computedStyle.paddingRight);
    const paddingY = Number.parseFloat(computedStyle.paddingTop) + Number.parseFloat(computedStyle.paddingBottom);
    const lineHeightPx = Number.parseFloat(computedStyle.lineHeight) || Number.parseFloat(computedStyle.fontSize) * clampTextLineHeight(item.lineHeight);
    const contentWidthPx = Math.max(...lines.map((line) => context.measureText(line || " ").width)) + paddingX + 2;
    const contentHeightPx = Math.max(1, lines.length) * lineHeightPx + paddingY;
    const nextWidth = Math.min(100, Math.max(1, (contentWidthPx / canvasWidth) * 100));
    const nextHeight = Math.min(100, Math.max(1, (contentHeightPx / canvasHeight) * 100));
    const anchorX = item.textAlign === "right" ? item.x + item.width : item.textAlign === "center" ? item.x + item.width / 2 : item.x;
    const nextX = item.textAlign === "right" ? anchorX - nextWidth : item.textAlign === "center" ? anchorX - nextWidth / 2 : item.x;
    const clampedX = Math.min(100 - nextWidth, Math.max(0, nextX));

    if (Math.abs(item.x - clampedX) < 0.01 && Math.abs(item.width - nextWidth) < 0.01 && Math.abs(item.height - nextHeight) < 0.01) {
      return;
    }

    onTextItemsChange((items) =>
      items.map((candidate) =>
        candidate.id === textItemId
          ? {
              ...candidate,
              x: clampedX,
              width: nextWidth,
              height: nextHeight
            }
          : candidate
      )
    );
  }

  function applySlotFrameDrag(clientX: number, clientY: number, resizeProportionally = false) {
    const dragState = slotFrameDragStateRef.current;

    if (!dragState) {
      return;
    }

    const deltaX = ((clientX - dragState.startClientX) / Math.max(1, dragState.canvasWidth)) * 100;
    const deltaY = ((clientY - dragState.startClientY) / Math.max(1, dragState.canvasHeight)) * 100;
    const baseFrame =
      dragState.mode === "move"
        ? getMovedSlotFrame(dragState, deltaX, deltaY, dragState.startWidth, dragState.startHeight, strongMagnetEnabled)
        : getResizedSlotFrame(dragState, deltaX, deltaY, resizeProportionally, strongMagnetEnabled);
    const snappedFrame = snapSlotFrame(baseFrame, dragState, resizeProportionally);
    const activeFrame = snappedFrame.frame;
    setSlotAlignmentGuides(snappedFrame.guides);
    setSlotDistanceGuides(dragState.mode === "move" ? getSlotDistanceGuides(activeFrame, dragState.snapTargetFrames) : []);
    slotFrameChangedRef.current =
      Math.abs(activeFrame.x - dragState.startX) > SLOT_BARRIER_EPSILON ||
      Math.abs(activeFrame.y - dragState.startY) > SLOT_BARRIER_EPSILON ||
      Math.abs(activeFrame.width - dragState.startWidth) > SLOT_BARRIER_EPSILON ||
      Math.abs(activeFrame.height - dragState.startHeight) > SLOT_BARRIER_EPSILON;

    onDraftItemsChange((items) =>
      items.map((item) => {
        if (item.slotIndex !== dragState.slotIndex) {
          return item;
        }

        return {
          ...item,
          x: activeFrame.x,
          y: activeFrame.y,
          width: dragState.mode === "move" ? item.width : activeFrame.width,
          height: dragState.mode === "move" ? item.height : activeFrame.height
        };
      })
    );

    onDraftSlotFramesChange?.((frames) => {
      const currentFrame = frames[dragState.slotIndex] ?? {
        x: dragState.startX,
        y: dragState.startY,
        width: dragState.startWidth,
        height: dragState.startHeight
      };

      return {
        ...frames,
        [dragState.slotIndex]: {
          ...currentFrame,
          x: activeFrame.x,
          y: activeFrame.y,
          width: dragState.mode === "move" ? currentFrame.width : activeFrame.width,
          height: dragState.mode === "move" ? currentFrame.height : activeFrame.height
        }
      };
    });
  }

  function undoLastSlotFrameChange() {
    if (!lastSlotFrameUndo) {
      return;
    }

    const restoredFrames = lastSlotFrameUndo.frames;
    const restoredSlotIndices = Object.keys(restoredFrames).map(Number);
    onDraftItemsChange((items) =>
      items.map((item) => {
        const frame = restoredFrames[item.slotIndex];

        return frame
          ? {
              ...item,
              x: frame.x,
              y: frame.y,
              width: frame.width,
              height: frame.height
            }
          : item;
      })
    );
    onDraftSlotFramesChange?.((frames) => ({ ...frames, ...restoredFrames }));
    setSelectedSlotIndices(restoredSlotIndices);

    if (restoredSlotIndices.length > 0) {
      onSelectedSlotIndexChange(restoredSlotIndices[restoredSlotIndices.length - 1]);
    }

    if (lastSlotFrameUndo.slotGapPx !== undefined) {
      onSlotGapPxChange?.(lastSlotFrameUndo.slotGapPx);
    }

    setLastSlotFrameUndo(null);
  }

  function endSlotFrameDrag() {
    if (slotFrameChangedRef.current && pendingSlotFrameUndoRef.current) {
      setLastSlotFrameUndo(pendingSlotFrameUndoRef.current);
    }

    slotFrameDragStateRef.current = null;
    pendingSlotFrameUndoRef.current = null;
    slotFrameChangedRef.current = false;
    setSlotAlignmentGuides(EMPTY_SLOT_ALIGNMENT_GUIDES);
    setSlotDistanceGuides([]);

    if (slotFramePointerMoveHandlerRef.current) {
      window.removeEventListener("pointermove", slotFramePointerMoveHandlerRef.current);
      slotFramePointerMoveHandlerRef.current = null;
    }

    if (slotFramePointerUpHandlerRef.current) {
      window.removeEventListener("pointerup", slotFramePointerUpHandlerRef.current);
      window.removeEventListener("pointercancel", slotFramePointerUpHandlerRef.current);
      slotFramePointerUpHandlerRef.current = null;
    }
  }

  function beginSlotFrameDrag(
    event: PointerEvent<HTMLButtonElement>,
    slotIndex: number,
    frame: SlotFrame,
    mode: SlotFrameDragState["mode"],
    resizeCorner: SlotResizeCorner = "bottom-right"
  ) {
    if (event.button !== 0) {
      return;
    }

    const bounds = event.currentTarget.closest("[data-album-spread-canvas]")?.getBoundingClientRect();

    if (!bounds) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    optionResizeModifierRef.current = event.altKey || optionResizeModifierRef.current;
    selectSlot(slotIndex);
    endSlotFrameDrag();
    pendingSlotFrameUndoRef.current = {
      frames: {
        [slotIndex]: {
          x: frame.x,
          y: frame.y,
          width: frame.width,
          height: frame.height
        }
      }
    };
    const snapTargetFrames = template.slots.flatMap((_, targetSlotIndex) => {
      if (targetSlotIndex === slotIndex) {
        return [];
      }

      const targetItem = draftItems.find((item) => item.slotIndex === targetSlotIndex);
      return [getSlotFrame(targetSlotIndex, targetItem)];
    });
    const snapTolerancePx = strongMagnetEnabled
      ? SLOT_STRONG_ALIGNMENT_SNAP_TOLERANCE_PX
      : SLOT_SOFT_ALIGNMENT_SNAP_TOLERANCE_PX;
    slotFrameDragStateRef.current = {
      slotIndex,
      mode,
      resizeCorner,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: frame.x,
      startY: frame.y,
      startWidth: frame.width,
      startHeight: frame.height,
      canvasWidth: bounds.width,
      canvasHeight: bounds.height,
      snapTargetFrames,
      snapToleranceX: (snapTolerancePx / Math.max(1, bounds.width)) * 100,
      snapToleranceY: (snapTolerancePx / Math.max(1, bounds.height)) * 100
    };

    const handleMove = (nativeEvent: globalThis.PointerEvent) => {
      nativeEvent.preventDefault();
      applySlotFrameDrag(nativeEvent.clientX, nativeEvent.clientY, nativeEvent.altKey || optionResizeModifierRef.current);
    };
    const handleEnd = () => endSlotFrameDrag();

    slotFramePointerMoveHandlerRef.current = handleMove;
    slotFramePointerUpHandlerRef.current = handleEnd;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
  }

  function beginTextDrag(event: PointerEvent<HTMLElement>, item: SpreadTextItem) {
    if (event.button !== 0 || !onTextItemsChange) {
      return;
    }

    const bounds = event.currentTarget.closest("[data-album-spread-canvas]")?.getBoundingClientRect();

    if (!bounds) {
      return;
    }

    selectTextItem(item.id);
    textDragStateRef.current = {
      id: item.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: item.x,
      startY: item.y,
      width: bounds.width,
      height: bounds.height
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function updateTextDrag(event: PointerEvent<HTMLElement>) {
    const dragState = textDragStateRef.current;

    if (!dragState || !onTextItemsChange) {
      return;
    }

    event.preventDefault();
    const deltaX = ((event.clientX - dragState.startClientX) / Math.max(1, dragState.width)) * 100;
    const deltaY = ((event.clientY - dragState.startClientY) / Math.max(1, dragState.height)) * 100;

    onTextItemsChange((items) =>
      items.map((item) =>
        item.id === dragState.id
          ? {
              ...item,
              x: Math.min(100 - item.width, Math.max(0, dragState.startX + deltaX)),
              y: Math.min(100 - item.height, Math.max(0, dragState.startY + deltaY))
            }
          : item
      )
    );
  }

  function endTextDrag(event: PointerEvent<HTMLElement>) {
    textDragStateRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleCanvasTextPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!isTextToolActive || !onCreateTextItem || (event.target as HTMLElement).closest("[data-album-text-item]")) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 100;
    const y = ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 100;
    onCreateTextItem({ x, y });
  }

  function resetDraft() {
    onDraftItemsChange(() => orderedItems);
    const firstSlotIndex = orderedItems[0]?.slotIndex ?? 0;
    setSelectedSlotIndices([firstSlotIndex]);
    onSelectedSlotIndexChange(firstSlotIndex);
    setLastSlotFrameUndo(null);
  }

  function centerSelectedSlotCrop() {
    onDraftItemsChange((items) =>
      items.map((item) =>
        item.slotIndex === selectedSlotIndex
          ? {
              ...item,
              cropX: 50,
              cropY: 50
            }
          : item
      )
    );
  }

  function getDraggedPhotoId(event: DragEvent<HTMLElement>) {
    return event.dataTransfer.getData("application/x-spetly-album-photo-id") || event.dataTransfer.getData("text/plain");
  }

  function hasDraggedAlbumPhoto(event: DragEvent<HTMLElement>) {
    return Array.from(event.dataTransfer.types).includes("application/x-spetly-album-photo-id");
  }

  function handleSlotDragOver(event: DragEvent<HTMLElement>, slotIndex: number) {
    if (!onPhotoDropToSlot || !hasDraggedAlbumPhoto(event)) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";

    if (dragOverSlotIndex !== slotIndex) {
      setDragOverSlotIndex(slotIndex);
    }

    if (selectedSlotIndex !== slotIndex) {
      selectSlot(slotIndex);
    } else {
      onFocusSpread?.();
    }
  }

  function handleSlotDragLeave(event: DragEvent<HTMLElement>, slotIndex: number) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }

    setDragOverSlotIndex((current) => (current === slotIndex ? null : current));
  }

  function handleSlotDrop(event: DragEvent<HTMLElement>, slotIndex: number) {
    const photoId = getDraggedPhotoId(event);

    if (!onPhotoDropToSlot || !photoId) {
      return;
    }

    event.preventDefault();
    setDragOverSlotIndex(null);
    selectSlot(slotIndex);
    onPhotoDropToSlot(slotIndex, photoId);
  }

  function renderSlotFrameControls(slotIndex: number, slotFrame: SlotFrame) {
    const pixelSize = getSlotPixelSize(slotFrame);

    return (
      <>
        <span
          aria-live="polite"
          className="pointer-events-none absolute bottom-2 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink/90 px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-white shadow-lg ring-1 ring-white/25"
        >
          {pixelSize.width} × {pixelSize.height} px
        </span>
        <button
          type="button"
          onPointerDown={(event) => beginSlotFrameDrag(event, slotIndex, slotFrame, "move")}
          className="absolute right-2 top-2 z-40 inline-flex size-7 cursor-grab items-center justify-center rounded-full bg-ink text-white shadow active:cursor-grabbing"
          title="Képdoboz mozgatása"
          aria-label="Képdoboz mozgatása"
        >
          <Move size={13} />
        </button>
        {SLOT_RESIZE_HANDLES.map((handle) => (
          <button
            key={handle.corner}
            type="button"
            onPointerDown={(event) => beginSlotFrameDrag(event, slotIndex, slotFrame, "resize", handle.corner)}
            className={`absolute z-40 inline-flex size-5 items-center justify-center rounded-full bg-white text-ink shadow ring-1 ring-ink/20 transition hover:bg-ink hover:text-white ${handle.className}`}
            title={`${handle.label} · ⌥ Option / Alt: méretarányos méretezés`}
            aria-label={handle.label}
          >
            <Maximize2 size={10} />
          </button>
        ))}
      </>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="rounded-md border border-ink/10 bg-paper p-3">
        <div className="mb-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <MousePointer2 size={15} />
              Oldalpár vászon
            </p>
            <span className="rounded-full border border-ink/10 bg-white px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-graphite/70">
              Köztes padding: {currentSlotGap.label}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={strongMagnetEnabled}
              onClick={() => onStrongMagnetEnabledChange?.(!strongMagnetEnabled)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition ${
                strongMagnetEnabled
                  ? "border-brass bg-brass/15 text-ink shadow-sm"
                  : "border-ink/10 bg-white text-graphite hover:border-brass hover:text-ink"
              }`}
              title="Kikapcsolva is megmarad a finom slotigazítás és a távolságjelzés"
            >
              <Magnet size={15} />
              Erős mágnes
              <span className="rounded-full bg-ink/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                {strongMagnetEnabled ? "Be" : "Ki"}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={selectedSlotIndices.length === template.slots.length}
              onClick={selectAllSlots}
              className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition ${
                selectedSlotIndices.length === template.slots.length
                  ? "border-ink bg-ink text-white"
                  : "border-ink/10 bg-white text-graphite hover:border-brass hover:text-ink"
              }`}
              title="Az oldalpár összes slotjának kijelölése"
            >
              <LayoutGrid size={15} />
              Összes slot
            </button>
            {template.slots.map((_, slotIndex) => {
              const isSelected = selectedSlotIndices.includes(slotIndex);
              const item = draftItems.find((draftItem) => draftItem.slotIndex === slotIndex);
              const hasPhoto = Boolean(item);
              const pixelSize = getSlotPixelSize(getSlotFrame(slotIndex, item));

              return (
                <button
                  key={`slot-button-${spread.id}-${slotIndex}`}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={(event) => selectSlotFromPointer(slotIndex, event)}
                  title="Shift / Cmd / Ctrl + kattintás: több slot kijelölése"
                  className={`min-h-11 rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                    isSelected ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-graphite hover:border-brass hover:text-ink"
                  }`}
                >
                  <span>
                    Slot {slotIndex + 1}
                    {!hasPhoto ? <span className="ml-1 text-xs opacity-60">üres</span> : null}
                  </span>
                  <span className="block font-mono text-[10px] font-normal tabular-nums opacity-70">
                    {pixelSize.width} × {pixelSize.height} px
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div
          data-album-canvas-viewport
          className={`overflow-auto overscroll-contain rounded-md bg-ink/[0.025] ${canvasZoom > 1 ? "max-h-[72vh] ring-1 ring-inset ring-ink/10" : ""}`}
        >
          <div className="mx-auto" style={{ width: `${Math.round(canvasZoom * 100)}%` }}>
            <div
              data-album-spread-canvas
              className={`relative aspect-[2/1] overflow-hidden rounded-md border border-ink/10 bg-white ${isTextToolActive ? "cursor-text" : ""}`}
              style={{ backgroundColor: ALBUM_SPREAD_BACKGROUND, containerType: "inline-size" }}
              onPointerDownCapture={handleCanvasTextPointerDown}
            >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 top-0 z-20 w-px -translate-x-1/2 bg-ink/35"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/4 top-0 z-20 w-px -translate-x-1/2 bg-ink/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-3/4 top-0 z-20 w-px -translate-x-1/2 bg-ink/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-1/2 z-20 h-px -translate-y-1/2 bg-ink/15"
          />
          {slotAlignmentGuides.vertical.map((position) => (
            <div
              key={`slot-vertical-guide-${position}`}
              data-slot-alignment-guide="vertical"
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 top-0 z-[60] w-px -translate-x-1/2 bg-brass shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
              style={{ left: `${position}%` }}
            />
          ))}
          {slotAlignmentGuides.horizontal.map((position) => (
            <div
              key={`slot-horizontal-guide-${position}`}
              data-slot-alignment-guide="horizontal"
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 z-[60] h-px -translate-y-1/2 bg-brass shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
              style={{ top: `${position}%` }}
            />
          ))}
          {slotDistanceGuides.map((guide, index) =>
            guide.axis === "horizontal" ? (
              <div
                key={`slot-distance-horizontal-${index}`}
                data-slot-distance-guide="horizontal"
                aria-hidden="true"
                className="pointer-events-none absolute z-[65] h-px bg-brass"
                style={{
                  left: `${guide.start}%`,
                  top: `${guide.crossPosition}%`,
                  width: `${guide.end - guide.start}%`
                }}
              >
                <span className="absolute -left-px -top-1.5 h-3 w-px bg-brass" />
                <span className="absolute -right-px -top-1.5 h-3 w-px bg-brass" />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-ink px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-white shadow">
                  {guide.distancePx} px
                </span>
              </div>
            ) : (
              <div
                key={`slot-distance-vertical-${index}`}
                data-slot-distance-guide="vertical"
                aria-hidden="true"
                className="pointer-events-none absolute z-[65] w-px bg-brass"
                style={{
                  left: `${guide.crossPosition}%`,
                  top: `${guide.start}%`,
                  height: `${guide.end - guide.start}%`
                }}
              >
                <span className="absolute -left-1.5 -top-px h-px w-3 bg-brass" />
                <span className="absolute -bottom-px -left-1.5 h-px w-3 bg-brass" />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-ink px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-white shadow">
                  {guide.distancePx} px
                </span>
              </div>
            )
          )}
          {template.slots.map((slot, slotIndex) => {
            const item = draftItems.find((draftItem) => draftItem.slotIndex === slotIndex);
            const isSelected = selectedSlotIndices.includes(slotIndex);
            const isPrimary = slotIndex === selectedSlotIndex;
            const cropPosition = item ? `${formatCropPosition(item.cropX)}% ${formatCropPosition(item.cropY)}%` : "50% 50%";
            const isDragOver = slotIndex === dragOverSlotIndex;
            const slotFrame = getSlotFrame(slotIndex, item);
            const edgeInsets = getPreviewSlotInsets(slotFrame);

            if (!item) {
              return (
                <div
                  key={`empty-slot-${spread.id}-${slotIndex}`}
                  onClick={(event) => selectSlotFromPointer(slotIndex, event)}
                  onDragOver={(event) => handleSlotDragOver(event, slotIndex)}
                  onDragLeave={(event) => handleSlotDragLeave(event, slotIndex)}
                  onDrop={(event) => handleSlotDrop(event, slotIndex)}
                  className={`absolute border border-dashed transition ${isSelected ? "overflow-visible" : "overflow-hidden"} ${
                    isDragOver
                      ? "z-20 border-brass bg-brass/15 shadow-[0_0_0_4px_rgba(181,143,77,0.18)]"
                      : isSelected
                        ? "z-10 border-ink bg-ink/[0.04] shadow-[0_0_0_3px_rgba(25,25,25,0.12)]"
                        : "border-ink/20 bg-white/65 hover:border-brass"
                  }`}
                  style={{
                    left: `calc(${slotFrame.x}% + ${edgeInsets.left}px)`,
                    top: `calc(${slotFrame.y}% + ${edgeInsets.top}px)`,
                    width: `calc(${slotFrame.width}% - ${edgeInsets.left + edgeInsets.right}px)`,
                    height: `calc(${slotFrame.height}% - ${edgeInsets.top + edgeInsets.bottom}px)`
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${slotIndex + 1}. üres slot kiválasztása`}
                >
                  <span className={`absolute left-2 top-2 rounded-md px-2 py-1 text-xs font-semibold ${isSelected ? "bg-ink text-white" : "bg-white/90 text-ink"}`}>
                    {slotIndex + 1}
                  </span>
                  <span className="flex h-full items-center justify-center px-3 text-center text-xs font-medium text-graphite/45">
                    Húzz ide képet lentről
                  </span>
                  {isPrimary ? renderSlotFrameControls(slotIndex, slotFrame) : null}
                </div>
              );
            }

            return (
              <div
                key={item.id}
                onClick={(event) => selectSlotFromPointer(item.slotIndex, event)}
                onPointerDown={(event) => beginCropDrag(event, item)}
                onPointerMove={updateCropDrag}
                onPointerUp={endCropDrag}
                onPointerCancel={endCropDrag}
                onDragOver={(event) => handleSlotDragOver(event, slotIndex)}
                onDragLeave={(event) => handleSlotDragLeave(event, slotIndex)}
                onDrop={(event) => handleSlotDrop(event, slotIndex)}
                className={`absolute border-0 bg-white transition ${isSelected ? "overflow-visible" : "overflow-hidden"} ${
                  isDragOver
                    ? "z-20 ring-2 ring-inset ring-brass shadow-[0_0_0_4px_rgba(181,143,77,0.2)]"
                    : isSelected
                      ? "z-10 ring-1 ring-inset ring-ink shadow-[0_0_0_3px_rgba(25,25,25,0.18)]"
                      : "hover:ring-1 hover:ring-inset hover:ring-brass"
                } cursor-grab touch-none active:cursor-grabbing`}
                style={{
                  left: `calc(${item.x}% + ${edgeInsets.left}px)`,
                  top: `calc(${item.y}% + ${edgeInsets.top}px)`,
                  width: `calc(${item.width}% - ${edgeInsets.left + edgeInsets.right}px)`,
                  height: `calc(${item.height}% - ${edgeInsets.top + edgeInsets.bottom}px)`,
                  touchAction: "none"
                }}
                role="button"
                tabIndex={0}
                aria-label={`${slotIndex + 1}. slot kiválasztása`}
              >
                <div className="absolute inset-0 overflow-hidden">
                  <Image
                    src={item.photo.thumbnailUrl || item.photo.imageUrl}
                    alt={item.photo.filename}
                    fill
                    unoptimized
                    sizes="(min-width: 1280px) 960px, 100vw"
                    className="object-cover"
                    draggable={false}
                    style={{
                      objectPosition: cropPosition,
                      transformOrigin: cropPosition,
                      transform: `scale(${item.photoZoom})`
                    }}
                  />
                </div>
                <span className={`absolute left-2 top-2 rounded-md px-2 py-1 text-xs font-semibold ${isSelected ? "bg-ink text-white" : "bg-white/90 text-ink"}`}>
                  {slotIndex + 1}
                </span>
                {isPrimary ? renderSlotFrameControls(item.slotIndex, slotFrame) : null}
              </div>
            );
          })}
          {textItems.map((item) => {
            const isSelected = selectedTextItemId === item.id;

            return (
              <div
                key={item.id}
                data-album-text-item
                className={`absolute z-30 touch-none bg-transparent ${isTextToolActive ? "cursor-text" : "cursor-grab active:cursor-grabbing"}`}
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                  width: `${item.width}%`,
                  height: `${item.height}%`,
                  color: item.color,
                  fontFamily: ALBUM_TEXT_FONT_STACKS[item.fontFamily] ?? ALBUM_TEXT_FONT_STACKS.playfair,
                  fontSize: `${item.fontSize * 0.2}cqw`,
                  lineHeight: clampTextLineHeight(item.lineHeight),
                  textAlign: item.textAlign as "left" | "center" | "right",
                  touchAction: "none"
                }}
                onPointerDown={(event) => {
                  selectTextItem(item.id);

                  if (!isTextToolActive) {
                    beginTextDrag(event, item);
                  }
                }}
                onPointerMove={(event) => {
                  if (!isTextToolActive) {
                    updateTextDrag(event);
                  }
                }}
                onPointerUp={(event) => {
                  if (!isTextToolActive) {
                    endTextDrag(event);
                  }
                }}
                onPointerCancel={(event) => {
                  if (!isTextToolActive) {
                    endTextDrag(event);
                  }
                }}
                onDoubleClick={() => onActivateTextTool?.()}
              >
                <textarea
                  ref={(element) => {
                    if (element) {
                      textAreaRefs.current.set(item.id, element);
                    } else {
                      textAreaRefs.current.delete(item.id);
                    }
                  }}
                  value={item.text}
                  readOnly={!isTextToolActive}
                  placeholder={isSelected && isTextToolActive ? "Írj ide…" : ""}
                  onFocus={() => selectTextItem(item.id)}
                  onChange={(event) => updateTextItem(item.id, { text: event.target.value })}
                  onPointerDown={(event) => {
                    if (isTextToolActive) {
                      event.stopPropagation();
                    }
                  }}
                  className="size-full resize-none overflow-hidden border-0 bg-transparent p-2 text-inherit outline-none placeholder:text-ink/35"
                  style={{
                    color: item.color,
                    fontFamily: ALBUM_TEXT_FONT_STACKS[item.fontFamily] ?? ALBUM_TEXT_FONT_STACKS.playfair,
                    fontSize: `${item.fontSize * 0.2}cqw`,
                    lineHeight: clampTextLineHeight(item.lineHeight),
                    textAlign: item.textAlign as "left" | "center" | "right",
                    pointerEvents: isTextToolActive ? "auto" : "none"
                  }}
                  aria-label="Album szöveg"
                />
              </div>
            );
          })}
            </div>
          </div>
        </div>
      </div>

      {selectedSlotIndices.length > 1 ? (
        <div className="rounded-md border border-brass/35 bg-brass/[0.06] p-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="text-sm font-semibold text-ink">Csoportos elrendezés</p>
              <p className="mt-1 text-xs leading-5 text-graphite/65">
                A köztes padding a képek látható szélei közötti távolság; az összes slot kijelölésekor állítható. A középre igazítás a teljes kijelölt csoportot mozgatja.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.12em] text-graphite/60">Köztes padding</span>
                <span className="flex h-10 items-center overflow-hidden rounded-md border border-ink/15 bg-white focus-within:border-brass">
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={1}
                    value={groupPaddingPx}
                    onChange={(event) => setGroupPaddingPx(Number(event.target.value))}
                    className="h-full w-24 border-0 bg-transparent px-3 text-sm font-medium text-ink outline-none"
                    aria-label="Köztes padding pixelben"
                    disabled={selectedSlotIndices.length !== template.slots.length}
                  />
                  <span className="pr-3 text-xs text-graphite/55">px</span>
                </span>
              </label>
              <button
                type="button"
                onClick={applySelectedSlotPadding}
                disabled={selectedSlotIndices.length !== template.slots.length}
                className="inline-flex h-10 items-center justify-center rounded-md bg-ink px-4 text-xs font-semibold text-white transition hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-40"
                title={selectedSlotIndices.length === template.slots.length ? "A képek közötti távolság beállítása" : "A padding beállításához jelöld ki az összes slotot"}
              >
                Alkalmaz
              </button>
              <button
                type="button"
                onClick={() => centerSelectedSlotGroup("horizontal")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-xs font-medium text-ink transition hover:border-brass"
                title="A kijelölt csoport vízszintes középre igazítása"
              >
                <AlignCenterHorizontal size={15} />
                Vízszintesen középre
              </button>
              <button
                type="button"
                onClick={() => centerSelectedSlotGroup("vertical")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-xs font-medium text-ink transition hover:border-brass"
                title="A kijelölt csoport függőleges középre igazítása"
              >
                <AlignCenterVertical size={15} />
                Függőlegesen középre
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="rounded-md border border-ink/10 bg-paper p-3">
        <div className="flex flex-col gap-3 rounded-md bg-white p-3 xl:flex-row xl:items-center xl:justify-between">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-graphite/60">
            {selectedSlotIndices.length > 1
              ? `Kijelölt slotok: ${selectedSlotIndices.map((slotIndex) => slotIndex + 1).join(", ")}`
              : `Aktív slot ${selectedSlotIndex + 1}`}
          </p>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold text-ink">{selectedItem?.photo.filename ?? "Nincs kép"}</p>
            <p className="mt-1 text-xs leading-5 text-graphite/60">
              {hasChanges ? "Nem mentett módosítások vannak. A fejléc Mentés gombja minden oldalpárt egyszerre ment." : "Képet húzással pozicionálsz a sloton belül."}
            </p>
            <p className="mt-1 text-xs leading-5 text-graphite/60">
              <kbd className="rounded border border-ink/15 bg-paper px-1.5 py-0.5 font-mono text-[11px] text-ink">⌥ Option / Alt</kbd> + sarokhúzás: arányos kicsinyítés vagy nagyítás, torzítás nélkül.
            </p>
            <p className="mt-1 text-xs leading-5 text-graphite/60">
              <kbd className="rounded border border-ink/15 bg-paper px-1.5 py-0.5 font-mono text-[11px] text-ink">Shift / Cmd / Ctrl</kbd> + kattintás: többes kijelölés. Nyilak: 1 px, <kbd className="rounded border border-ink/15 bg-paper px-1.5 py-0.5 font-mono text-[11px] text-ink">Shift</kbd> + nyíl: 10 px, mágnes nélkül.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={centerSelectedSlotCrop}
              disabled={!selectedItem}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-xs font-medium text-ink transition hover:border-ink/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <MousePointer2 size={14} />
              Középre
            </button>
            <button
              type="button"
              onClick={undoLastSlotFrameChange}
              disabled={!lastSlotFrameUndo}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-xs font-medium text-ink transition hover:border-ink/30 disabled:cursor-not-allowed disabled:opacity-40"
              title="Utolsó slot mozgatás visszavonása"
            >
              <RotateCcw size={14} />
              Slot vissza
            </button>
            <button
              type="button"
              onClick={resetDraft}
              disabled={!hasChanges}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-xs font-medium text-ink transition hover:border-ink/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw size={14} />
              Vissza
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
