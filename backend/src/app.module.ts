import { AccountsModule } from './accounts/accounts.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AssistantModule } from './assistant/assistant.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { GeoModule } from './geo/geo.module.js';
import { HealthModule } from './health/health.module.js';
import { I18nModule } from './i18n/i18n.module.js';
import { MailModule } from './mail/mail.module.js';
import { PlansModule } from './plans/plans.module.js';
import { ProfilesModule } from './profiles/profiles.module.js';
import { ShareModule } from './share/share.module.js';
import { StoriesModule } from './stories/stories.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    I18nModule,
    DatabaseModule,
    MailModule,
    HealthModule,
    AuthModule,
    AssistantModule,
    PlansModule,
    StoriesModule,
    ShareModule,
    GeoModule,
    ProfilesModule,
    AccountsModule,
  ],
})
export class AppModule {}
