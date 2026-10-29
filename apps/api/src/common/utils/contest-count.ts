import { Prisma } from '@skillgap/prisma';

/**
 * Contest states that count toward a player's "No. of Contest" total.
 *
 * A contest only counts once it has actually started. `createContest` inserts an
 * ACCEPTED `ContestParticipant` row for the host at creation time (and pending
 * rows for invitees), so counting participations without a state filter also
 * counts open/pending contests that nobody has joined yet.
 *
 * Included:
 * - `active`  — the contest has started.
 * - `voting`  — derived from `active` once voting opens.
 * - `disputed`— a dispute can only be raised on a contest that was active.
 * - `completed` — settled normally or through dispute resolution.
 *
 * Excluded:
 * - `pending`  — created but not yet started (including open contests with no
 *                opponent). This is the state that inflated the profile count.
 * - `cancelled`— never became a played contest.
 */
export const COUNTABLE_CONTEST_STATES = [
  'active',
  'voting',
  'disputed',
  'completed',
] as const;

/**
 * Match a `Contest` that should count toward a contest total.
 *
 * `settled: true` is kept alongside the state list because settlement sets both
 * (`settled: true` + `state: 'completed'`); this also keeps legacy rows that
 * were settled before the state machine existed counted.
 */
export const countableContestWhere = (): Prisma.ContestWhereInput => ({
  OR: [{ settled: true }, { state: { in: [...COUNTABLE_CONTEST_STATES] } }],
});

/**
 * Relation filter for `User.contestParticipations` / `User.hostedContests`
 * style relations. Use as:
 *
 * ```ts
 * _count: {
 *   select: {
 *     contestParticipations: { where: countableContestParticipationWhere() },
 *   },
 * }
 * ```
 *
 * Also usable as a `some` predicate:
 * `contestParticipations: { some: countableContestParticipationWhere() }`.
 */
export const countableContestParticipationWhere =
  (): Prisma.ContestParticipantWhereInput => ({
    contest: countableContestWhere(),
  });
