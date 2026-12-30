import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/decorators.js';
import { PHOTO_MAX_BYTES } from '../storage/photo.js';
import type { User } from '../users/user.js';
import {
  PublishDto,
  SlideDto,
  SlideOrderDto,
  StoryCreateDto,
  StoryLayoutDto,
  StoryMusicDto,
  StoryTitleDto,
} from './stories.dto.js';
import { StoriesService } from './stories.service.js';

@Controller('stories')
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Get()
  list(@CurrentUser() me: User) {
    return this.stories.list(me.id);
  }

  @Post()
  create(@CurrentUser() me: User, @Body() body: StoryCreateDto) {
    return this.stories.create(me.id, body);
  }

  @Get(':id')
  get(@CurrentUser() me: User, @Param('id') id: string) {
    return this.stories.get(me.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Body() body: StoryTitleDto,
  ) {
    return this.stories.update(me, id, body);
  }

  @Put(':id/music')
  music(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Body() body: StoryMusicDto,
  ) {
    return this.stories.setMusic(me, id, body.music);
  }

  @Put(':id/layout')
  layout(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Body() body: StoryLayoutDto,
  ) {
    return this.stories.setLayout(me, id, body.layout);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() me: User, @Param('id') id: string) {
    return this.stories.remove(me.id, id);
  }

  @Post(':id/slides')
  createSlide(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Body() body: SlideDto,
  ) {
    return this.stories.createSlide(me, id, body);
  }

  @Patch(':id/slides/:slideId')
  updateSlide(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @Body() body: SlideDto,
  ) {
    return this.stories.updateSlide(me, id, slideId, body);
  }

  @Delete(':id/slides/:slideId')
  removeSlide(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
  ) {
    return this.stories.removeSlide(me.id, id, slideId);
  }

  @Post(':id/slides/:slideId/photos')
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: PHOTO_MAX_BYTES, files: 1 },
    }),
  )
  addPhoto(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @UploadedFile() photo: { buffer: Buffer } | undefined,
  ) {
    return this.stories.addPhoto(me, id, slideId, photo?.buffer);
  }

  @Delete(':id/slides/:slideId/photos/:photoId')
  removePhoto(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @Param('photoId') photoId: string,
  ) {
    return this.stories.removePhoto(me, id, slideId, photoId);
  }

  @Put(':id/slides/order')
  order(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Body() body: SlideOrderDto,
  ) {
    return this.stories.order(me, id, body.ids);
  }

  @Post(':id/publish')
  publish(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Body() body: PublishDto,
  ) {
    // No body at all means public, as before the friends option.
    return this.stories.publish(me, id, body?.visibility);
  }

  @Post(':id/unpublish')
  @HttpCode(204)
  unpublish(@CurrentUser() me: User, @Param('id') id: string) {
    return this.stories.unpublish(me, id);
  }
}
