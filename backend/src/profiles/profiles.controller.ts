import { Body, Controller, Get, Param, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { CurrentUser, Public } from '../auth/decorators.js';
import { readSessionCookie } from '../auth/session-cookie.js';
import { toUserView, type User } from '../users/user.js';
import { ProfileDto, UsernameDto } from './profile.dto.js';
import { ProfilesService, type Profile } from './profiles.service.js';

/** Anyone can open an adventurer's page; the session, when sent, says whether it's theirs. */
@Public()
@Controller('public/profiles')
export class PublicProfilesController {
  constructor(
    private readonly profiles: ProfilesService,
    private readonly auth: AuthService,
  ) {}

  @Get(':slug')
  async get(
    @Param('slug') slug: string,
    @Req() request: Request,
  ): Promise<Profile> {
    const token = readSessionCookie(request);
    const viewer = token ? await this.auth.authenticate(token) : null;
    return this.profiles.bySlug(slug, viewer?.id ?? null);
  }
}

/** The signed-in adventurer edits their own page: title, description and username (its address). */
@Controller('profile')
export class ProfileController {
  constructor(private readonly profiles: ProfilesService) {}

  @Put()
  update(@CurrentUser() me: User, @Body() body: ProfileDto) {
    return this.profiles.update(me.id, body);
  }

  /** `?u=`: whether that username can be theirs, as they type. */
  @Get('username')
  usernameStatus(@CurrentUser() me: User, @Query('u') username = '') {
    return this.profiles.usernameStatus(me.id, String(username).slice(0, 60));
  }

  @Put('username')
  async changeUsername(@CurrentUser() me: User, @Body() body: UsernameDto) {
    return {
      user: toUserView(
        await this.profiles.changeUsername(me.id, body.username),
      ),
    };
  }
}
