import { Module } from '@nestjs/common';
import { IntegrationsModule } from '../integrations.module';
import { PersistenceModule } from '../persistence/persistence.module';
import { WorkerLoop } from './worker-loop';

@Module({
  imports: [PersistenceModule, IntegrationsModule],
  providers: [WorkerLoop],
})
export class WorkerModule {}
