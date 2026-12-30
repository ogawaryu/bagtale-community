import {
  Body,
  Controller,
  Delete,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { Public } from '../auth/decorators.js';
import { assertServiceToken } from '../auth/service-token.js';
import { PHOTO_MAX_BYTES } from '../storage/photo.js';
import { SlideTextDto, StoryTitleDto } from './stories.dto.js';
import { StoriesService } from './stories.service.js';

/**
 * The admin API edits any story (ADMIN_API_TOKEN): its title, each slide's title, place and text, and the pictures, through the same
 * code as the author's edits (files compressed, stored and removed alike), or deletes it whole.
 */
@Public()
@Controller('internal/stories')
export class InternalStoriesController {
  constructor(
    private readonly stories: StoriesService,
    private readonly config: ConfigService,
  ) {}

  /** "Excluir história": the story, its slides, photos and reports, and the photos' files. */
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
  ) {
    this.check(authorization);
    await this.stories.remove(await this.stories.ownerOf(id), id);
  }

  @Patch(':id')
  rename(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Body() body: StoryTitleDto,
  ) {
    this.check(authorization);
    return this.stories.renameStory(id, body);
  }

  @Patch(':id/slides/:slideId')
  editSlide(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @Body() body: SlideTextDto,
  ) {
    this.check(authorization);
    return this.stories.editSlideText(id, slideId, body);
  }

  /** "Adicionar imagem": one more picture on the slide, within the author's plan. */
  @Post(':id/slides/:slideId/photos')
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: PHOTO_MAX_BYTES, files: 1 },
    }),
  )
  addPhoto(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @UploadedFile() photo: { buffer: Buffer } | undefined,
  ) {
    this.check(authorization);
    return this.stories.addPhotoAsAdmin(id, slideId, photo?.buffer);
  }

  /** "Trocar imagem": the slide's pictures become this one (compressed like the app's). */
  @Put(':id/slides/:slideId/photo')
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: PHOTO_MAX_BYTES, files: 1 },
    }),
  )
  async replacePhoto(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @UploadedFile() photo: { buffer: Buffer } | undefined,
  ) {
    this.check(authorization);
    return this.stories.replacePhotos(id, slideId, photo?.buffer);
  }

  /** "Remover": the picture and its file go. */
  @Delete(':id/slides/:slideId/photos/:photoId')
  async removePhoto(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @Param('photoId') photoId: string,
  ) {
    this.check(authorization);
    const owner = { id: await this.stories.ownerOf(id) };
    return this.stories.removePhoto(owner, id, slideId, photoId);
  }

  private check(authorization: string | undefined) {
    assertServiceToken(
      authorization,
      this.config.get<string>('ADMIN_API_TOKEN'),
    );
  }
}
