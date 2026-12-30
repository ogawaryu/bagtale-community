export const MAX_TITLE_CHARS = 80;
export const MAX_PLACE_CHARS = 80;
/** A trip answer (story title). */
export const MAX_ANSWER_CHARS = 100;
/** A slide answer: the experience at that point, what makes it special. */
export const MAX_SLIDE_ANSWER_CHARS = 120;
export const MAX_PREVIOUS_CHARS = 400;
export const MAX_SLIDE_TEXT_CHARS = 300;
/** An adventurer's page (mirrors backend/src/profiles/profile.dto.ts). */
export const MAX_PROFILE_TITLE_CHARS = 60;
export const MAX_PROFILE_BIO_CHARS = 300;
/** Stories sent to suggest the page: the newest ones are enough. */
export const MAX_PROFILE_STORIES = 10;

/** What the person did with a suggestion, as the app tells the admin API. */
export const CALL_OUTCOMES = ['accepted', 'edited', 'discarded'] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];
