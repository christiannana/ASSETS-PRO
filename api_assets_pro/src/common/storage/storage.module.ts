import { Global, Module } from '@nestjs/common';
import { LocalStorageService, StorageService } from './local-storage.service';

@Global()
@Module({
  providers: [{ provide: StorageService, useClass: LocalStorageService }],
  exports: [StorageService],
})
export class StorageModule {}
