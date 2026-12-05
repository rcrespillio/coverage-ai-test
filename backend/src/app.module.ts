import { Module } from '@nestjs/common';
import { ApiModule } from './infrastructure/http/api.module';
import { WorkerModule } from './infrastructure/worker/worker.module';

@Module({
  imports: [ApiModule, WorkerModule],
})
export class AppModule {}
