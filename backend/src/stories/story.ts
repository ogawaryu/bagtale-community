import type { Look } from '../users/user.js';

export const STORY_TITLE_MAX = 80;
export const SLIDE_TITLE_MAX = 80;
export const SLIDE_PLACE_MAX = 80;
export const SLIDE_TEXT_MAX = 300;
export const SLIDE_ANSWER_MAX = 120;
export const TRIP_ANSWER_MAX = 100;
export const REPORT_MESSAGE_MAX = 500;

/** The player's themes (frontend `lib/chiptune.ts`). */
export const MUSIC_THEMES = [
  'none',
  'classic',
  'beach',
  'city',
  'adventure',
] as const;
export type MusicTheme = (typeof MUSIC_THEMES)[number];

/** How the player shows the story: the full map, or map and content side by side. */
export const LAYOUTS = ['explore', 'split'] as const;
export type StoryLayout = (typeof LAYOUTS)[number];

/** Why someone reports a story ("Denunciar"); labels in the app and the admin API. */
export const REPORT_REASONS = [
  'offensive',
  'sexual',
  'violence',
  'spam',
  'privacy',
  'copyright',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** The slide's "Gerar com IA" answers. */
export interface SlideAnswers {
  experience: string;
  special: string;
}

/** The three answers about the trip the story starts from. */
export interface StoryTrip {
  destination: string;
  highlight: string;
  special: string;
}

/** private: only the author; friends: anyone signed in with the link; public: anyone with it. */
export const VISIBILITIES = ['private', 'friends', 'public'] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export type Published = Exclude<Visibility, 'private'>;

export interface StoryRow {
  id: string;
  userId: string;
  title: string;
  slug: string | null;
  visibility: Visibility;
  /** Null for stories made before the trip questions. */
  trip: StoryTrip | null;
  /** People who watched it (each once; the author doesn't count). */
  views: number;
  /** The player's theme. */
  music: MusicTheme;
  layout: StoryLayout;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SlideRow {
  id: string;
  storyId: string;
  position: number;
  title: string;
  place: string | null;
  lng: number;
  lat: number;
  text: string;
  answers: SlideAnswers;
  /** Where it is (reverse geocoding); null until looked up. */
  country: string | null;
  countryCode: string | null;
  region: string | null;
  city: string | null;
  locatedLng: number | null;
  locatedLat: number | null;
  createdAt: Date;
}

/** A slide's photo as the app shows it: where to load it from and its size. */
export interface SlidePhotoView {
  id: string;
  url: string;
  width: number;
  height: number;
}

export type SlideWithPhotos = SlideRow & { photos: SlidePhotoView[] };

export type StoryDetail = StoryRow & {
  slides: SlideWithPhotos[];
  locked: boolean;
};

/** A public story in the community list. */
export interface CommunityStory {
  slug: string;
  title: string;
  /** Its first photos, for the card. */
  coverPhotos: SlidePhotoView[];
  destination: string | null;
  /** The first slide's text, shortened; null when it has none. */
  excerpt: string | null;
  publishedAt: Date | null;
  views: number;
  slideCount: number;
  author: PublicAuthor;
}

/** The author as anyone may see them: never e-mail or ids. */
export interface PublicAuthor {
  name: string;
  look: Look;
  profileSlug: string;
}

export interface PublicStory {
  title: string;
  slug: string;
  visibility: Published;
  publishedAt: Date | null;
  /** People who watched it, this visit included. */
  views: number;
  author: PublicAuthor;
  /** "Feito com Bagtale" on the player: the author's plan carries it (`plans.branding`). */
  branding: boolean;
  music: MusicTheme;
  layout: StoryLayout;
  slides: Array<
    Pick<
      SlideRow,
      | 'position'
      | 'title'
      | 'place'
      | 'lng'
      | 'lat'
      | 'text'
      | 'country'
      | 'countryCode'
      | 'region'
      | 'city'
    > & {
      photos: SlidePhotoView[];
    }
  >;
}
