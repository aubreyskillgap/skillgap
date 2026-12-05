-- Phase 1 / plan 01-04 — payment-scoped backfill + duplicate repair (D-08, C1-01).
--
-- Data-only migration. It NEVER deletes a row and NEVER mutates `reference`.
-- Only `paymentReference` (the new idempotency key, deposit/withdrawal write paths
-- only) is written. Settlement/escrow/transfer reference classes are left untouched.
--
-- Both statements are idempotent and safe to re-execute even after the companion
-- unique-index migration (`<ts>_unique_payment_reference`) has been applied: a
-- duplicate `reference` group is reduced to EXACTLY ONE non-null `paymentReference`
-- (settled first, then earliest `timestamp`, then `id`) and the redundant rows keep
-- `paymentReference IS NULL`. `reference`, `amount` and `status` are never changed.

-- 1) Backfill: give each deposit/withdrawal reference group exactly one non-null
--    `paymentReference` equal to its `reference`. Unique references and the winner
--    of a duplicate group are filled. Redundant duplicate rows stay NULL (repaired
--    below). Ranking is by reference so the outcome is deterministic and the
--    statement cannot transiently collide under the unique index.
UPDATE "transactions" t
SET "paymentReference" = t."reference"
WHERE t."type" IN ('deposit', 'withdrawal')
  AND t."reference" IS NOT NULL
  AND t."reference" NOT LIKE 'settle\_%'
  AND t."reference" NOT LIKE 'escrow\_%'
  AND t."reference" NOT LIKE 'ref\_comm\_%'
  AND t."reference" NOT LIKE 'TRF\_INT\_%'
  AND t."paymentReference" IS DISTINCT FROM t."reference"
  AND t.id IN (
    SELECT id
    FROM (
      SELECT
        id,
        ROW_NUMBER() OVER (
          PARTITION BY "reference"
          ORDER BY
            CASE WHEN status IN ('success', 'successful') THEN 0 ELSE 1 END,
            "timestamp" ASC,
            id ASC
        ) AS rn
      FROM "transactions"
      WHERE "type" IN ('deposit', 'withdrawal')
        AND "reference" IS NOT NULL
    ) ranked
    WHERE ranked.rn = 1
  );

-- 2) Repair: within deposit/withdrawal rows that carry a non-null `paymentReference`,
--    keep the winner of each `paymentReference` group and null the redundant rows.
--    This normalises any pre-existing duplicate key values (e.g. from an earlier
--    blanket backfill). It is a no-op after statement 1 on clean data. No row is
--    deleted and redundant rows keep their `reference` and `status` untouched.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY "paymentReference"
      ORDER BY
        CASE WHEN status IN ('success', 'successful') THEN 0 ELSE 1 END,
        "timestamp" ASC,
        id ASC
    ) AS rn
  FROM "transactions"
  WHERE "type" IN ('deposit', 'withdrawal')
    AND "paymentReference" IS NOT NULL
)
UPDATE "transactions" t
SET "paymentReference" = NULL
FROM ranked r
WHERE r.id = t.id
  AND r.rn > 1;
