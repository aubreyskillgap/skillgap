import {
  COUNTABLE_CONTEST_STATES,
  countableContestParticipationWhere,
  countableContestWhere,
} from './contest-count';

/**
 * DB-FREE unit spec for the "No. of Contest" counted-states contract.
 *
 * The bug: `_count.contestParticipations` counted every `ContestParticipant`
 * row, and `createContest` inserts an ACCEPTED row for the host immediately —
 * so pending/open contests (no opponent yet) inflated every profile surface.
 *
 * These assertions lock the filter shape used by `users.service` (mobile
 * profile) and `dashboard.service` (website player table/details).
 */
describe('countableContestWhere', () => {
  const states = [...COUNTABLE_CONTEST_STATES];

  it('counts only started or settled contests', () => {
    expect([...states].sort()).toEqual(
      ['active', 'completed', 'disputed', 'voting'].sort(),
    );
  });

  it('never counts pending or cancelled contests', () => {
    expect(states).not.toContain('pending');
    expect(states).not.toContain('cancelled');
  });

  it('filters on settled=true OR a counted state', () => {
    expect(countableContestWhere()).toEqual({
      OR: [{ settled: true }, { state: { in: states } }],
    });
  });
});

describe('countableContestParticipationWhere', () => {
  it('applies the contest filter to the participation relation', () => {
    expect(countableContestParticipationWhere()).toEqual({
      contest: countableContestWhere(),
    });
  });
});
