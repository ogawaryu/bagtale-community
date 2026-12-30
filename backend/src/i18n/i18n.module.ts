import {
  type ArgumentsHost,
  Catch,
  HttpException,
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { APP_FILTER, BaseExceptionFilter } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { localeFrom, runWithLocale } from './locale.js';
import { translate } from './messages.js';

/** Every request runs with the locale of its `Accept-Language` (see `currentLocale`). */
function localeMiddleware(request: Request, _: Response, next: NextFunction) {
  runWithLocale(localeFrom(request.headers['accept-language']), next);
}

/** Sends an error's `message` (a string or validation's list) in the request's language. */
@Catch(HttpException)
export class TranslateFilter extends BaseExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const body = exception.getResponse();
    if (typeof body === 'object' && body !== null && 'message' in body) {
      const { message } = body as { message: unknown };
      const translated =
        typeof message === 'string'
          ? translate(message)
          : Array.isArray(message)
            ? message.map((item) =>
                typeof item === 'string' ? translate(item) : item,
              )
            : message;
      if (translated !== message) {
        host
          .switchToHttp()
          .getResponse<Response>()
          .status(exception.getStatus())
          .json({ ...body, message: translated });
        return;
      }
    }
    super.catch(exception, host);
  }
}

@Module({ providers: [{ provide: APP_FILTER, useClass: TranslateFilter }] })
export class I18nModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(localeMiddleware).forRoutes('*');
  }
}
