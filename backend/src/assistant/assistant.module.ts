import { Module } from '@nestjs/common';
import { AssistantController } from './assistant.controller.js';
import { AssistantEval } from './assistant.eval.js';
import { AssistantQueue } from './assistant.queue.js';
import { AssistantService } from './assistant.service.js';
import { AssistantStore } from './assistant.store.js';
import { InternalAssistantsController } from './internal-assistants.controller.js';

@Module({
  controllers: [AssistantController, InternalAssistantsController],
  providers: [AssistantService, AssistantQueue, AssistantStore, AssistantEval],
})
export class AssistantModule {}
