/** Who signs in: `adventurer` writes stories in the app, `root` is left from the hosted product and can't sign in. */
export const ROLES = ['root', 'adventurer'] as const;
export type Role = (typeof ROLES)[number];

export const BODIES = ['man', 'woman'] as const;
export const HATS = [
  'none',
  'cap',
  'explorer',
  'straw',
  'beanie',
  'crown',
  'pirate',
] as const;
export const ACCESSORIES = [
  'none',
  'camera',
  'binoculars',
  'map',
  'compass',
  'lantern',
] as const;
export const SHIRT_COLORS = [
  '#e879a6',
  '#38bdf8',
  '#a3e635',
  '#fb923c',
  '#a78bfa',
  '#facc15',
  '#f87171',
  '#2dd4bf',
  '#334155',
  '#f5f5f4',
] as const;
export const HAIR_COLORS = [
  '#1c1917',
  '#44403c',
  '#57534e',
  '#7c2d12',
  '#b91c1c',
  '#f59e0b',
  '#fde68a',
  '#e7e5e4',
  '#7c3aed',
  '#0e7490',
] as const;
export const PANTS_COLORS = [
  '#1e293b',
  '#334155',
  '#44403c',
  '#1e3a5f',
  '#3f3f46',
] as const;
export const SHOES_COLORS = [
  '#f8fafc',
  '#1c1917',
  '#57534e',
  '#7c2d12',
  '#334155',
] as const;

export interface Look {
  body: (typeof BODIES)[number];
  shirt: (typeof SHIRT_COLORS)[number];
  hair: (typeof HAIR_COLORS)[number];
  pants: (typeof PANTS_COLORS)[number];
  shoes: (typeof SHOES_COLORS)[number];
  hat: (typeof HATS)[number];
  accessory: (typeof ACCESSORIES)[number];
}

/** A user row without the password hash. */
export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  tokenVersion: number;
  color: string;
  hair: string;
  look: Look;
  /** The plan in effect (`plans.id`). */
  planId: string;
  /** Their username, their public page's address: `/p/<profileSlug>`. */
  profileSlug: string;
  /** When they went through the "Como usar" tour; null until then. */
  onboardedAt: Date | null;
  /** When they opened the confirmation link; null until then (the app stays locked). */
  emailVerifiedAt: Date | null;
  /** Deactivated in the admin API: can't sign in while set. */
  disabledAt: Date | null;
  createdAt: Date;
}

/** Columns safe to select; never add `passwordHash` here. */
export const USER_COLUMNS = [
  'id',
  'role',
  'name',
  'email',
  'tokenVersion',
  'color',
  'hair',
  'look',
  'planId',
  'profileSlug',
  'onboardedAt',
  'emailVerifiedAt',
  'disabledAt',
  'createdAt',
] as const;

/** What the API returns about a user. */
export type UserView = {
  onboarded: boolean;
  emailConfirmed: boolean;
} & Pick<
  User,
  | 'id'
  | 'role'
  | 'name'
  | 'email'
  | 'color'
  | 'hair'
  | 'look'
  | 'planId'
  | 'profileSlug'
>;

export function toUserView(user: User): UserView {
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    color: user.color,
    hair: user.hair,
    look: user.look,
    planId: user.planId,
    profileSlug: user.profileSlug,
    onboarded: user.onboardedAt !== null,
    emailConfirmed: user.emailVerifiedAt !== null,
  };
}

/** The character's look until the adventurer changes it. */
export const DEFAULT_LOOK: Look = {
  body: 'man',
  shirt: '#38bdf8',
  hair: '#1c1917',
  pants: '#1e293b',
  shoes: '#f8fafc',
  hat: 'none',
  accessory: 'none',
};
