import type { Visibility } from '@/data/types';
import { GET_APP_URL } from './links';

// Share-sheet texts for Friends. Plain words, no prices or deals.

export const VISIBILITY_TEXT: Record<Visibility, string> = {
  public: 'Anyone on Drinkpicks can see your shelf.',
  friends: 'Only friends and groups you add can see it.',
  private: 'Only you can see your bar.',
};

export const VISIBILITY_LABEL: Record<Visibility, string> = { public: 'Public', friends: 'Friends', private: 'Private' };

/** Invite link in Share my bar and Invite a friend: the Drinkpicks website (Glen, December 9).
 * It becomes the App Store page when APP_STORE_LIVE in links.ts is turned on. */
export const INVITE_URL = GET_APP_URL;

export function inviteFriendText(myName: string): string {
  const who = myName.trim() || 'A friend';
  return `${who} uses Drinkpicks to keep track of the home bar and plan party drinks. Must be 21+.\n${INVITE_URL}`;
}

export function shareBarText(myName: string, bottles: { name: string }[]): string {
  const who = myName.trim() ? `${myName.trim()}'s bar` : 'My bar';
  const top = bottles.slice(0, 6).map((b) => `• ${b.name}`);
  const more = bottles.length > 6 ? [`and ${bottles.length - 6} more`] : [];
  return [
    `This is my bar. ${who} on Drinkpicks: ${bottles.length} ${bottles.length === 1 ? 'bottle' : 'bottles'}.`,
    ...top,
    ...more,
    '',
    `Build your own bar in Drinkpicks. Free, for adults 21+:`,
    INVITE_URL,
    '',
    'Please drink responsibly.',
  ].join('\n');
}
