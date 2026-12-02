-- Keep the ten-photo story layout symmetric around the album spine.
-- Only untouched legacy layouts are migrated; manually adjusted spreads are preserved.
CREATE TEMP TABLE "_TenDenseStoryGridLegacySpread" (
  "id" TEXT PRIMARY KEY,
  "mirrored" BOOLEAN NOT NULL
);

INSERT INTO "_TenDenseStoryGridLegacySpread" ("id", "mirrored")
SELECT spread."id", candidate."mirrored"
FROM "AlbumDesignSpread" AS spread
CROSS JOIN (VALUES (FALSE), (TRUE)) AS candidate("mirrored")
WHERE spread."layoutKey" = 'ten-dense-story-grid'
  AND (
    (
      spread."slotFrames" IS NULL
      AND (
        candidate."mirrored" = FALSE
        OR EXISTS (
          SELECT 1
          FROM "AlbumDesignSpreadItem" AS existing_item
          WHERE existing_item."spreadId" = spread."id"
        )
      )
    )
    OR spread."slotFrames" = CASE
      WHEN candidate."mirrored" THEN
        '[{"slotIndex":0,"x":75,"y":16,"width":25,"height":34},{"slotIndex":1,"x":51,"y":16,"width":24,"height":34},{"slotIndex":2,"x":26,"y":16,"width":25,"height":34},{"slotIndex":3,"x":14,"y":16,"width":12,"height":34},{"slotIndex":4,"x":0,"y":16,"width":14,"height":34},{"slotIndex":5,"x":75,"y":50,"width":25,"height":34},{"slotIndex":6,"x":63,"y":50,"width":12,"height":34},{"slotIndex":7,"x":51,"y":50,"width":12,"height":34},{"slotIndex":8,"x":26,"y":50,"width":25,"height":34},{"slotIndex":9,"x":0,"y":50,"width":26,"height":34}]'::jsonb
      ELSE
        '[{"slotIndex":0,"x":0,"y":16,"width":25,"height":34},{"slotIndex":1,"x":25,"y":16,"width":24,"height":34},{"slotIndex":2,"x":49,"y":16,"width":25,"height":34},{"slotIndex":3,"x":74,"y":16,"width":12,"height":34},{"slotIndex":4,"x":86,"y":16,"width":14,"height":34},{"slotIndex":5,"x":0,"y":50,"width":25,"height":34},{"slotIndex":6,"x":25,"y":50,"width":12,"height":34},{"slotIndex":7,"x":37,"y":50,"width":12,"height":34},{"slotIndex":8,"x":49,"y":50,"width":25,"height":34},{"slotIndex":9,"x":74,"y":50,"width":26,"height":34}]'::jsonb
    END
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "AlbumDesignSpreadItem" AS item
    LEFT JOIN (
      VALUES
        (0, 0.0, 16.0, 25.0, 34.0),
        (1, 25.0, 16.0, 24.0, 34.0),
        (2, 49.0, 16.0, 25.0, 34.0),
        (3, 74.0, 16.0, 12.0, 34.0),
        (4, 86.0, 16.0, 14.0, 34.0),
        (5, 0.0, 50.0, 25.0, 34.0),
        (6, 25.0, 50.0, 12.0, 34.0),
        (7, 37.0, 50.0, 12.0, 34.0),
        (8, 49.0, 50.0, 25.0, 34.0),
        (9, 74.0, 50.0, 26.0, 34.0)
    ) AS legacy("slotIndex", "x", "y", "width", "height")
      ON legacy."slotIndex" = item."slotIndex"
    WHERE item."spreadId" = spread."id"
      AND (
        legacy."slotIndex" IS NULL
        OR ABS(item."x" - CASE WHEN candidate."mirrored" THEN 100 - legacy."x" - legacy."width" ELSE legacy."x" END) > 0.000001
        OR ABS(item."y" - legacy."y") > 0.000001
        OR ABS(item."width" - legacy."width") > 0.000001
        OR ABS(item."height" - legacy."height") > 0.000001
      )
  )
ON CONFLICT ("id") DO NOTHING;

UPDATE "AlbumDesignSpreadItem" AS item
SET
  "x" = CASE
    WHEN migrated."mirrored" THEN
      CASE item."slotIndex"
        WHEN 0 THEN 75 WHEN 1 THEN 50 WHEN 2 THEN 25 WHEN 3 THEN 12.5 WHEN 4 THEN 0
        WHEN 5 THEN 75 WHEN 6 THEN 62.5 WHEN 7 THEN 50 WHEN 8 THEN 25 WHEN 9 THEN 0
      END
    ELSE
      CASE item."slotIndex"
        WHEN 0 THEN 0 WHEN 1 THEN 25 WHEN 2 THEN 50 WHEN 3 THEN 75 WHEN 4 THEN 87.5
        WHEN 5 THEN 0 WHEN 6 THEN 25 WHEN 7 THEN 37.5 WHEN 8 THEN 50 WHEN 9 THEN 75
      END
  END,
  "width" = CASE
    WHEN item."slotIndex" IN (3, 4, 6, 7) THEN 12.5
    ELSE 25
  END,
  "updatedAt" = CURRENT_TIMESTAMP
FROM "_TenDenseStoryGridLegacySpread" AS migrated
WHERE item."spreadId" = migrated."id";

UPDATE "AlbumDesignSpread" AS spread
SET
  "slotFrames" = CASE
    WHEN migrated."mirrored" THEN
      '[{"slotIndex":0,"x":75,"y":16,"width":25,"height":34},{"slotIndex":1,"x":50,"y":16,"width":25,"height":34},{"slotIndex":2,"x":25,"y":16,"width":25,"height":34},{"slotIndex":3,"x":12.5,"y":16,"width":12.5,"height":34},{"slotIndex":4,"x":0,"y":16,"width":12.5,"height":34},{"slotIndex":5,"x":75,"y":50,"width":25,"height":34},{"slotIndex":6,"x":62.5,"y":50,"width":12.5,"height":34},{"slotIndex":7,"x":50,"y":50,"width":12.5,"height":34},{"slotIndex":8,"x":25,"y":50,"width":25,"height":34},{"slotIndex":9,"x":0,"y":50,"width":25,"height":34}]'::jsonb
    ELSE
      '[{"slotIndex":0,"x":0,"y":16,"width":25,"height":34},{"slotIndex":1,"x":25,"y":16,"width":25,"height":34},{"slotIndex":2,"x":50,"y":16,"width":25,"height":34},{"slotIndex":3,"x":75,"y":16,"width":12.5,"height":34},{"slotIndex":4,"x":87.5,"y":16,"width":12.5,"height":34},{"slotIndex":5,"x":0,"y":50,"width":25,"height":34},{"slotIndex":6,"x":25,"y":50,"width":12.5,"height":34},{"slotIndex":7,"x":37.5,"y":50,"width":12.5,"height":34},{"slotIndex":8,"x":50,"y":50,"width":25,"height":34},{"slotIndex":9,"x":75,"y":50,"width":25,"height":34}]'::jsonb
  END,
  "updatedAt" = CURRENT_TIMESTAMP
FROM "_TenDenseStoryGridLegacySpread" AS migrated
WHERE spread."id" = migrated."id";

DROP TABLE "_TenDenseStoryGridLegacySpread";
