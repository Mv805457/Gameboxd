export type User = {
  id: string;
  username: string;
  displayName: string | null;
  email: string;
  role: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  favoriteGenres?: string[];
  favoritePlatforms?: string[];
  hasPassword?: boolean;
  oauthProviders?: string[];
};
export type Game = {
  externalId: number;
  name: string;
  slug: string | null;
  coverUrl: string | null;
  released: string | null;
  backgroundUrl?: string | null;
  externalRating: number | null;
  description: string | null;
  website: string | null;
  genres: { id: number; name: string; slug: string }[];
  platforms: string[];
  developers: string[];
  publishers: string[];
  tags?: { id: number; name: string; slug: string }[];
  screenshots?: { id: number; image: string }[];
  stores?: { id: number; name: string; url: string | null }[];
};
export type GamePage = { count: number; results: Game[]; hasNext: boolean };
export type Status =
  | 'WISHLIST'
  | 'PLANNED'
  | 'PLAYING'
  | 'COMPLETED'
  | 'ON_HOLD'
  | 'DROPPED'
  | 'REPLAY';
export const statuses: { value: Status; label: string }[] = [
  { value: 'WISHLIST', label: 'Wishlist' },
  { value: 'PLANNED', label: 'Planning' },
  { value: 'PLAYING', label: 'Playing' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'ON_HOLD', label: 'On hold' },
  { value: 'DROPPED', label: 'Dropped' },
  { value: 'REPLAY', label: 'Replay' },
];
export type Entry = {
  id: string;
  status: Status;
  version: number;
  totalMinutes: number;
  ratingHalf: number | null;
  favorite: boolean;
  visibility: 'PRIVATE' | 'FOLLOWERS' | 'PUBLIC';
  platform?: string | null;
  notes?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  replayCount?: number;
  game: {
    id: string;
    rawgId: number;
    name: string;
    coverUrl: string | null;
    releasedAt: string | null;
  };
};
export type LibraryPage = { items: Entry[]; total: number; page: number; hasNext: boolean };
export type Summary = {
  played: number;
  completed: number;
  dropped?: number;
  backlog?: number;
  completionPercentage: number;
  totalMinutes: number;
  averageRating: number | null;
  counts: Record<string, number>;
  favoriteGenres?: { name: string; count: number }[];
  topPlatforms?: { platform: string; minutes: number }[];
  mostPlayedGames?: { name: string; rawgId: number | null; minutes: number }[];
  reviewActivity?: { reviews: number; likesReceived: number; commentsReceived: number };
};
export type UserCard = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  isPrivate: boolean;
};
export type Profile = UserCard & {
  canView: boolean;
  followStatus: 'PENDING' | 'ACCEPTED' | null;
  isMutual?: boolean;
  isMuted?: boolean;
  bannerUrl?: string | null;
  favoriteGenres?: string[];
  favoritePlatforms?: string[];
  bio?: string | null;
  createdAt?: string;
  followers?: number;
  following?: number;
};
export type NotificationPage = {
  items: {
    id: string;
    kind: string;
    readAt: string | null;
    createdAt: string;
    actor: { id: string; username: string; displayName: string | null } | null;
    data?: Record<string, unknown>;
  }[];
  unreadCount: number;
  nextCursor: string | null;
};
