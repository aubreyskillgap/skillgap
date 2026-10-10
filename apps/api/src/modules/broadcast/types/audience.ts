/**
 * Phase 5 — broadcast audience segment vocabulary.
 *
 * Plan 05-01 OWNS this declaration (single source of truth): the segment list
 * and its derived union type. Plan 05-02 EXTENDS this same file with the
 * predicate builders (`buildSegmentWhere` / `buildAudienceWhere` /
 * `wellFormedTokenWhere` / `chunk`) rather than declaring a second copy.
 */
export const AUDIENCE_SEGMENTS = [
  'all',
  'openToContest',
  'onlineNow',
  'playersOnly',
] as const;

export type AudienceSegment = (typeof AUDIENCE_SEGMENTS)[number];
