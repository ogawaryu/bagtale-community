import type { Knex } from 'knex';
import * as users from './20261015120000_users.js';
import * as plansAndPayments from './20261016120000_plans_and_payments.js';
import * as stories from './20261016130000_stories.js';
import * as slidePosition from './20261016140000_slide_position.js';
import * as storyTrip from './20261016150000_story_trip.js';
import * as slideAnswers from './20261016160000_slide_answers.js';
import * as storyFriends from './20261016170000_story_friends.js';
import * as storyViews from './20261016180000_story_views.js';
import * as slideText300 from './20261016190000_slide_text_300.js';
import * as planSearches from './20261016200000_plan_searches.js';
import * as profiles from './20261016210000_profiles.js';
import * as userOnboarded from './20261016230000_user_onboarded.js';
import * as slidePhotos from './20261016240000_slide_photos.js';
import * as slideLocation from './20261016250000_slide_location.js';
import * as userTerms from './20261017120000_user_terms.js';
import * as assistants from './20261017150000_assistants.js';
import * as moderation from './20261018120000_moderation.js';
import * as planPhotos from './20261018130000_plan_photos.js';
import * as proPerks from './20261018140000_pro_perks.js';
import * as storyLayout from './20261018150000_story_layout.js';
import * as emailConfirmation from './20261023120000_email_confirmation.js';
import * as usernames from './20261024120000_usernames.js';
import * as assistantInsights from './20261025120000_assistant_insights.js';
import * as openSource from './20261230120000_open_source.js';

type Migration = Knex.Migration & { name: string };

/** Every migration, oldest first. Register new files here: they're bundled, not read from disk. */
const MIGRATIONS: Migration[] = [
  { name: '20261015120000_users', ...users },
  { name: '20261016120000_plans_and_payments', ...plansAndPayments },
  { name: '20261016130000_stories', ...stories },
  { name: '20261016140000_slide_position', ...slidePosition },
  { name: '20261016150000_story_trip', ...storyTrip },
  { name: '20261016160000_slide_answers', ...slideAnswers },
  { name: '20261016170000_story_friends', ...storyFriends },
  { name: '20261016180000_story_views', ...storyViews },
  { name: '20261016190000_slide_text_300', ...slideText300 },
  { name: '20261016200000_plan_searches', ...planSearches },
  { name: '20261016210000_profiles', ...profiles },
  { name: '20261016230000_user_onboarded', ...userOnboarded },
  { name: '20261016240000_slide_photos', ...slidePhotos },
  { name: '20261016250000_slide_location', ...slideLocation },
  { name: '20261017120000_user_terms', ...userTerms },
  { name: '20261017150000_assistants', ...assistants },
  { name: '20261018120000_moderation', ...moderation },
  { name: '20261018130000_plan_photos', ...planPhotos },
  { name: '20261018140000_pro_perks', ...proPerks },
  { name: '20261018150000_story_layout', ...storyLayout },
  { name: '20261023120000_email_confirmation', ...emailConfirmation },
  { name: '20261024120000_usernames', ...usernames },
  { name: '20261025120000_assistant_insights', ...assistantInsights },
  { name: '20261230120000_open_source', ...openSource },
];

export const migrationSource: Knex.MigrationSource<Migration> = {
  getMigrations: () => Promise.resolve(MIGRATIONS),
  getMigrationName: (migration) => migration.name,
  getMigration: (migration) => Promise.resolve(migration),
};
