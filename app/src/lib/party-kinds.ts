// Party types. The host picks one when making a party; "Other" takes a custom name.

export const PARTY_KINDS = [
  { id: 'birthday', label: 'Birthday' },
  { id: 'wedding', label: 'Wedding' },
  { id: 'ceremony', label: 'Ceremony' },
  { id: 'graduation', label: 'Graduation' },
  { id: 'game_night', label: 'Game night' },
  { id: 'other', label: 'Other' },
] as const;

export type PartyKind = (typeof PARTY_KINDS)[number]['id'];

export const isPartyKind = (v: unknown): v is PartyKind => PARTY_KINDS.some((k) => k.id === v);

/** "Birthday", or the host's own name for an "Other" party ("Housewarming"). */
export function kindLabel(kind: PartyKind | null | undefined, custom?: string | null): string {
  if (kind === 'other') return custom?.trim() || 'Party';
  return PARTY_KINDS.find((k) => k.id === kind)?.label ?? 'Party';
}

/** A starting party name, used when the host leaves the name empty. */
export function defaultTitle(kind: PartyKind, custom?: string | null): string {
  switch (kind) {
    case 'game_night':
      return 'Game Night';
    case 'other':
      return custom?.trim() || 'Get-together';
    default:
      return kindLabel(kind);
  }
}
