import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../database/knex.js';
import { StoriesService } from '../stories/stories.service.js';
import type { CommunityStory } from '../stories/story.js';
import { USER_COLUMNS, type Look, type User } from '../users/user.js';
import type { ProfileDto } from './profile.dto.js';
import { translate } from '../i18n/messages.js';
import { usernameProblem } from './username.js';

const TAKEN = 'Esse nome já está em uso.';

/** An adventurer's public page: never their e-mail or ids. */
export interface Profile {
  slug: string;
  name: string;
  look: Look;
  /** Null until they write one; the app shows a default. */
  title: string | null;
  bio: string | null;
  /** Whether the one viewing it is its owner (and can edit it). */
  isOwner: boolean;
  stories: CommunityStory[];
}

@Injectable()
export class ProfilesService {
  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly stories: StoriesService,
  ) {}

  async bySlug(slug: string, viewerId: string | null): Promise<Profile> {
    const user = await this.db('users')
      .where({ profileSlug: slug.toLowerCase(), role: 'adventurer' })
      .first<{
        id: string;
        name: string;
        look: Look;
        profileSlug: string;
        profileTitle: string | null;
        profileBio: string | null;
      }>('id', 'name', 'look', 'profileSlug', 'profileTitle', 'profileBio');
    if (!user) throw new NotFoundException('Página não encontrada.');
    return {
      slug: user.profileSlug,
      name: user.name,
      look: user.look,
      title: user.profileTitle,
      bio: user.profileBio,
      isOwner: viewerId === user.id,
      stories: await this.stories.community({ userId: user.id, limit: 200 }),
    };
  }

  /**
   * Whether `username` can be this adventurer's (the rules, then nobody else has it): answered as
   * the person types, before saving.
   */
  async usernameStatus(
    userId: string,
    username: string,
  ): Promise<{ username: string; available: boolean; message: string | null }> {
    const wanted = username.trim().toLowerCase();
    const problem = usernameProblem(wanted);
    if (problem)
      return {
        username: wanted,
        available: false,
        message: translate(problem),
      };
    const owner: { id: string } | undefined = await this.db('users')
      .where({ profileSlug: wanted })
      .first('id');
    if (owner && owner.id !== userId)
      return {
        username: wanted,
        available: false,
        message: translate(TAKEN),
      };
    return { username: wanted, available: true, message: null };
  }

  /** Changes the adventurer's username (their page's address): 400 if invalid, 409 if taken. */
  async changeUsername(userId: string, username: string): Promise<User> {
    const status = await this.usernameStatus(userId, username);
    // Thrown in Portuguese, like every error: the filter puts it in the request's language.
    const problem = usernameProblem(status.username);
    if (problem) throw new BadRequestException(problem);
    if (!status.available) throw new ConflictException(TAKEN);
    try {
      const [user]: User[] = await this.db('users')
        .where({ id: userId })
        .update({ profileSlug: status.username })
        .returning([...USER_COLUMNS]);
      return user;
    } catch (error) {
      // Someone took it between the check and the save.
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException(TAKEN);
      throw error;
    }
  }

  /** Only the signed-in adventurer's own page: there's no way to name another one. */
  async update(
    userId: string,
    body: ProfileDto,
  ): Promise<Pick<Profile, 'title' | 'bio'>> {
    const title = body.title.trim() || null;
    const bio = body.bio.trim() || null;
    await this.db('users')
      .where({ id: userId })
      .update({ profileTitle: title, profileBio: bio });
    return { title, bio };
  }
}
