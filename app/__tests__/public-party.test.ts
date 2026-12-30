import { joinProblem, openToBring } from '@/lib/community';

jest.mock('@/lib/supabase', () => ({ supabase: () => null }));

describe('public parties: bring a drink', () => {
  it('counts what is still open, leaving my own claim in', () => {
    expect(openToBring({ qty: 2, claimed: 0, mine: 0, covered: false })).toBe(2);
    expect(openToBring({ qty: 2, claimed: 1, mine: 1, covered: false })).toBe(2);
    expect(openToBring({ qty: 2, claimed: 2, mine: 0, covered: false })).toBe(0);
    expect(openToBring({ qty: 24, claimed: 30, mine: 0, covered: false })).toBe(0);
  });
  it('never opens a drink the host already has', () => {
    expect(openToBring({ qty: 5, claimed: 0, mine: 0, covered: true })).toBe(0);
  });
  it('turns server errors into plain words', () => {
    expect(joinProblem({ message: 'Someone is already bringing all of this one' })).toBe('Someone is already bringing all of this one.');
    expect(joinProblem({ message: 'Too many requests today. Try again tomorrow.' })).toBe('Too many requests today. Try again tomorrow.');
    expect(joinProblem({ message: 'Not found' })).toBe('This party is no longer shared.');
    expect(joinProblem(new Error('network'))).toMatch(/connection/);
  });
});
