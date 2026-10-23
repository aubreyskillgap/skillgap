import type { AudienceSegment } from '@/types/broadcast';

export const SEGMENT_LABELS: Record<AudienceSegment, string> = {
  all: 'All users',
  openToContest: 'Open to contest',
  onlineNow: 'Online now',
  playersOnly: 'Players only',
};

/**
 * Human-readable audience description for a persisted broadcast.
 *
 * A broadcast stores a segment AND an explicit pick list, and the API unions
 * the two (D-01). Rendering only the segment label hid every hand-picked
 * recipient: a send with users checked while the segment stayed on "All users"
 * was stored as `segment='all'` + `pickedUserIds=[...]` and displayed as
 * "All users". Composing both persisted fields makes the targeted subset
 * visible without changing the (correct) union resolution.
 */
export function formatAudienceLabel(
  segment: AudienceSegment | string,
  pickedUserIds: readonly string[] | null | undefined,
): string {
  const segmentLabel = SEGMENT_LABELS[segment as AudienceSegment] ?? segment;
  const pickedCount = pickedUserIds?.length ?? 0;

  if (pickedCount === 0) return segmentLabel;
  if (segment === 'all') return `Selected users (${pickedCount})`;
  return `${segmentLabel} + ${pickedCount} selected`;
}

/**
 * Full-fidelity description for tooltips: states the segment and the pick
 * count separately so a union is never misread as an intersection.
 */
export function describeAudience(
  segment: AudienceSegment | string,
  pickedUserIds: readonly string[] | null | undefined,
): string {
  const segmentLabel = SEGMENT_LABELS[segment as AudienceSegment] ?? segment;
  const pickedCount = pickedUserIds?.length ?? 0;

  if (pickedCount === 0) return segmentLabel;

  const picked = `${pickedCount} hand-picked user${pickedCount === 1 ? '' : 's'}`;
  if (segment === 'all') {
    return `All users plus ${picked}`;
  }
  return `${segmentLabel} plus ${picked}`;
}
