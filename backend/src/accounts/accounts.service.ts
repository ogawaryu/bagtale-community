import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../database/knex.js';
import { Storage } from '../storage/storage.js';
import { StoriesService } from '../stories/stories.service.js';

/**
 * Deleting an account, the one way for both the adventurer (Configurações) and the admin API: the
 * account and everything under it (stories, slides, photos, views: cascade), then the photo files.
 */
@Injectable()
export class AccountsService {
  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly stories: StoriesService,
    private readonly storage: Storage,
  ) {}

  async deleteAccount(userId: string): Promise<void> {
    const user: { id: string } | undefined = await this.db('users')
      .where({ id: userId })
      .first('id');
    if (!user) throw new NotFoundException('Conta não encontrada.');
    const keys = await this.stories.photoKeysOfUser(user.id);
    await this.db('users').where({ id: user.id }).delete();
    await this.storage.remove(keys);
  }
}
