import type { Crowd } from '@/lib/crowd';
import type { Bucket } from '@/lib/levels';
import type { PartyKind } from '@/lib/party-kinds';

export type Visibility = 'public' | 'friends' | 'private';
export type Store = 'instacart' | 'ubereats' | 'doordash' | 'totalwine' | 'specs';
export type ReadingSource = 'tap' | 'scan' | 'restock';
export type ItemSource = 'from_bar' | 'claimed' | 'gifted' | 'needed';
export type Rsvp = 'yes' | 'maybe' | 'no' | 'invited';
export type PayApp = 'venmo' | 'cashapp' | 'zelle';

export type Profile = {
  id: string;
  name: string;
  ageConfirmedAt: string | null;
  onboarded: boolean;
  weekendCheckOn: boolean;
  /** 1 = Sunday ... 7 = Saturday (expo-notifications weekday). Default 5 = Thursday. */
  weekendCheckDay: number;
  /** "HH:MM" 24h. Default "18:00". */
  weekendCheckTime: string;
  soundOn: boolean;
  hapticsOn: boolean;
  visibility: Visibility;
  venmoHandle: string | null;
  cashappHandle: string | null;
  zelleHandle: string | null;
  /** Optional, typed by the user. Used for "Trending near you". Never from GPS. */
  city: string | null;
  termsAcceptedAt: string | null;
  createdAt: string;
};

export type BarItem = {
  id: string;
  catalogId: string | null;
  name: string;
  category: string;
  sizeMl: number | null;
  /** Beer, seltzer, cider: how many in the pack. Level is then left / packSize. Null for bottles. */
  packSize: number | null;
  level: number;
  status: Bucket;
  boughtAtStore: string | null;
  pricePaid: number | null;
  imageUri: string | null;
  rating: number | null;
  notes: string | null;
  visibleToFriends: boolean;
  isSample: boolean;
  addedAt: string;
  updatedAt: string;
  /** Where it lives: "Bar cart", "Kitchen". Null when not set. */
  location: string | null;
};

export type NewBarItem = {
  name: string;
  category: string;
  catalogId?: string | null;
  sizeMl?: number | null;
  packSize?: number | null;
  level?: number;
  boughtAtStore?: string | null;
  pricePaid?: number | null;
  imageUri?: string | null;
  isSample?: boolean;
  visibleToFriends?: boolean;
};

export type LevelReading = { id: string; barItemId: string; level: number; source: ReadingSource; createdAt: string };

export type CatalogBottle = { id: string; name: string; brand: string | null; category: string; defaultSizeMl: number | null; barcode: string | null; image: string | null };

export type WishlistItem = { id: string; name: string; category: string | null; imageUri: string | null; fromFriendId: string | null; createdAt: string; hunting: boolean; huntNote: string | null };

export type FriendBottle = { name: string; category: string; level: number; imageKey?: string };
export type Friend = { id: string; name: string; initials: string; color: string | null; bar: FriendBottle[]; partyCount: number; isSample: boolean; createdAt: string };
export type FriendGroup = { id: string; name: string; memberIds: string[]; isSample: boolean };

export type Party = {
  id: string;
  title: string;
  dateTime: string;
  place: string | null;
  hostId: string | null;
  hostName: string | null;
  isMine: boolean;
  guestCount: number;
  guestsOnlyList: boolean;
  isSample: boolean;
  kind: PartyKind;
  kindLabel: string | null;
  /** Optional, about the party as a whole. Never about one guest. */
  crowd: Crowd | null;
  /** Drinks the host says their friends like. */
  likes: string[];
  shareToken: string | null;
  remoteId: string | null;
  publishedAt: string | null;
  createdAt: string;
};
export type PartyGuest = { id: string; partyId: string; name: string; initials: string | null; color: string | null; rsvp: Rsvp; notDrinking: boolean };
export type PartyItem = {
  id: string;
  partyId: string;
  name: string;
  category: string | null;
  imageKey: string | null;
  qty: number;
  unit: string | null;
  source: ItemSource;
  claimedBy: string | null;
  barItemId: string | null;
  wentFast: boolean;
  /** Recap rating, 1 to 5, after the party. */
  rating: number | null;
  sort: number;
};
export type PartySuggestion = { id: string; partyId: string; name: string; imageKey: string | null; suggestedBy: string; votes: number; voted: boolean; added: boolean; createdAt: string };
export type PartyExtra = { id: string; partyId: string; label: string; amount: number; payeeHandle: string; payeeApp: PayApp; paidBy: { name: string; confirmed: boolean }[] };

export type TastingScore = { id: string; partyId: string; itemId: string; taster: string; score: number; note: string | null; updatedAt: string };

export type RestockItem = { id: string; barItemId: string | null; name: string; category: string | null; qty: number; createdAt: string };
export type HandoffEntry = { id: string; store: Store; items: { name: string; qty: number; barItemId: string | null }[]; createdAt: string; receivedAt: string | null };
export type ScanLog = { id: string; createdAt: string; bottlesFound: number; mode: 'demo' | 'live' };

export type HiddenKind = 'friend' | 'party' | 'list' | 'user';
export type HiddenContent = { id: string; kind: HiddenKind; target: string; label: string | null; blocked: boolean; createdAt: string };
