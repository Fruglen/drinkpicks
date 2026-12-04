import { runOutWarnings, consumptionRate } from '@/lib/runout';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-04T20:00:00Z');
const at = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();

describe('consumptionRate', () => {
  it('needs 3 readings over 7+ days', () => {
    expect(consumptionRate([{ level: 1, createdAt: at(10) }, { level: 0.5, createdAt: at(0) }])).toBeNull();
    expect(consumptionRate([{ level: 1, createdAt: at(3) }, { level: 0.8, createdAt: at(2) }, { level: 0.5, createdAt: at(0) }])).toBeNull();
  });
  it('computes a falling slope', () => {
    const r = consumptionRate([{ level: 0.5, createdAt: at(14) }, { level: 0.32, createdAt: at(7) }, { level: 0.15, createdAt: at(0) }]);
    expect(r).toBeCloseTo(0.025, 3);
  });
  it('restarts after a refill', () => {
    const r = consumptionRate([
      { level: 0.6, createdAt: at(20) }, { level: 0.3, createdAt: at(15) }, { level: 0.1, createdAt: at(12) },
      { level: 1, createdAt: at(5) }, { level: 0.9, createdAt: at(2) },
    ]);
    expect(r).toBeNull();
  });
  it('ignores flat history', () => {
    expect(consumptionRate([{ level: 0.5, createdAt: at(14) }, { level: 0.5, createdAt: at(7) }, { level: 0.5, createdAt: at(0) }])).toBeNull();
  });
});

describe('runOutWarnings', () => {
  const readings = [
    { barItemId: 'remy', level: 0.5, createdAt: at(14) },
    { barItemId: 'remy', level: 0.32, createdAt: at(7) },
    { barItemId: 'remy', level: 0.15, createdAt: at(0) },
    { barItemId: 'slow', level: 1, createdAt: at(30) },
    { barItemId: 'slow', level: 0.95, createdAt: at(15) },
    { barItemId: 'slow', level: 0.9, createdAt: at(0) },
  ];
  const bar = [
    { id: 'remy', name: 'Rémy Martin 1738', level: 0.15 },
    { id: 'slow', name: 'Jameson', level: 0.9 },
  ];
  it('warns about the bottle that runs out within a week', () => {
    const w = runOutWarnings(bar, readings, [], NOW);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ name: 'Rémy Martin 1738', daysLeft: 6, beforeParty: null });
  });
  it('links it to the next party of mine when it runs out before then', () => {
    const w = runOutWarnings(bar, readings, [{ title: 'Game Night', dateTime: new Date(NOW + 8 * DAY).toISOString(), isMine: true }], NOW);
    expect(w[0].beforeParty?.title).toBe('Game Night');
  });
  it('ignores other people\'s parties', () => {
    const w = runOutWarnings(bar, readings, [{ title: 'Ada', dateTime: new Date(NOW + 8 * DAY).toISOString(), isMine: false }], NOW);
    expect(w[0].beforeParty).toBeNull();
  });
});
