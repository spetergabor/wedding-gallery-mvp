import assert from "node:assert/strict";
import test from "node:test";
import { mirrorAlbumDesignSlotFramesHorizontally } from "../album-design-slot-frames";

test("horizontally mirrors slot positions without changing their size or orientation", () => {
  const frames = {
    0: { x: 0, y: 10, width: 65, height: 35 },
    1: { x: 70, y: 5, width: 25, height: 80 }
  };

  assert.deepEqual(mirrorAlbumDesignSlotFramesHorizontally(frames), {
    0: { x: 35, y: 10, width: 65, height: 35 },
    1: { x: 5, y: 5, width: 25, height: 80 }
  });
});

test("mirroring the same slot frames twice restores the original layout", () => {
  const frames = {
    0: { x: 4.5, y: 12, width: 41.25, height: 30 },
    1: { x: 61, y: 17, width: 32, height: 67 }
  };

  const mirrored = mirrorAlbumDesignSlotFramesHorizontally(frames);

  assert.deepEqual(mirrorAlbumDesignSlotFramesHorizontally(mirrored), frames);
});
