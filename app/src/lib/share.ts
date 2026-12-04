import type { Visibility } from '@/data/types';

// Share-sheet texts for Friends. Plain words, no prices or deals.

export const VISIBILITY_TEXT: Record<Visibility, string> = {
  public: 'Anyone on Drinkpicks can see your shelf.',
  friends: 'Only friends and groups you add can see it.',
  private: 'Only you can see your bar.',
};

export const VISIBILITY_LABEL: Record<Visibility, string> = { public: 'Public', friends: 'Friends', private: 'Private' };

/** Invite link. The guest web page and real friend links come with accounts (M3). */
export const INVITE_URL = 'drinkpicks://friends';

export function inviteFriendText(myName: string): string {
  const who = myName.trim() || 'A friend';
  return `${who} wants to share bars on Drinkpicks, the app that keeps track of your home bar and party drinks. Must be 21+.\n${INVITE_URL}`;
}

export function shareBarText(myName: string, bottles: { name: string }[]): string {
  const who = myName.trim() ? `${myName.trim()}'s bar` : 'My bar';
  const top = bottles.slice(0, 6).map((b) => `• ${b.name}`);
  const more = bottles.length > 6 ? [`and ${bottles.length - 6} more`] : [];
  return [`${who} on Drinkpicks: ${bottles.length} ${bottles.length === 1 ? 'bottle' : 'bottles'}.`, ...top, ...more, '', 'Please drink responsibly.'].join('\n');
}
