// Host badges: small rewards for hosting and for keeping a good shelf. Never for drinking:
// nothing here counts what was poured or finished.

export type BadgeInput = {
  /** Your own parties that have started (samples left out). */
  hosted: number;
  /** Most guests at one of your parties. */
  biggestParty: number;
  /** Your parties with a non-alcoholic drink on the list. */
  zeroProofParties: number;
  /** Different party kinds you have hosted (game day, birthday, ...). */
  kindsHosted: number;
  bottles: number;
  kinds: number;
  rated: number;
};

export type Badge = { id: string; name: string; how: string; earned: boolean; progress: string };

type Def = { id: string; name: string; how: string; value: (i: BadgeInput) => number; goal: number; unit: [string, string] };

const DEFS: Def[] = [
  { id: 'first_party', name: 'Host', how: 'Host your first party', value: (i) => i.hosted, goal: 1, unit: ['party', 'parties'] },
  { id: 'regular', name: 'Regular host', how: 'Host 5 parties', value: (i) => i.hosted, goal: 5, unit: ['party', 'parties'] },
  { id: 'legend', name: 'Party legend', how: 'Host 10 parties', value: (i) => i.hosted, goal: 10, unit: ['party', 'parties'] },
  { id: 'full_house', name: 'Full house', how: 'Have 10 guests at one party', value: (i) => i.biggestParty, goal: 10, unit: ['guest', 'guests'] },
  { id: 'zero_proof', name: 'Zero-proof friendly', how: 'Put a non-alcoholic drink on 3 party lists', value: (i) => i.zeroProofParties, goal: 3, unit: ['party', 'parties'] },
  { id: 'theme_host', name: 'Theme host', how: 'Host 3 kinds of party', value: (i) => i.kindsHosted, goal: 3, unit: ['kind', 'kinds'] },
  { id: 'stocked', name: 'Well stocked', how: 'Keep 20 bottles on your shelf', value: (i) => i.bottles, goal: 20, unit: ['bottle', 'bottles'] },
  { id: 'explorer', name: 'Explorer', how: 'Have 6 kinds on your shelf', value: (i) => i.kinds, goal: 6, unit: ['kind', 'kinds'] },
  { id: 'critic', name: 'Critic', how: 'Rate 10 bottles', value: (i) => i.rated, goal: 10, unit: ['bottle', 'bottles'] },
];

/** Every badge, earned first, then the closest to earning. */
export function hostBadges(i: BadgeInput): Badge[] {
  return DEFS.map((d) => {
    const v = Math.max(0, d.value(i));
    const earned = v >= d.goal;
    return { id: d.id, name: d.name, how: d.how, earned, progress: earned ? 'Earned' : `${v} of ${d.goal} ${d.unit[d.goal === 1 ? 0 : 1]}`, _r: v / d.goal };
  })
    .sort((a, b) => Number(b.earned) - Number(a.earned) || b._r - a._r)
    .map(({ _r, ...b }) => b);
}
