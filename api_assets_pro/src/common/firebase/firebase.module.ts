import { Global, Module } from '@nestjs/common';
import { SettingsModule } from '../../modules/settings/settings.module';
import { FirebasePhotoService } from './firebase-photo.service';
import { FirebaseStorageService } from './firebase-storage.service';
import { LocalPhotoController } from './local-photo.controller';

@Global()
@Module({
  imports: [SettingsModule],
  controllers: [LocalPhotoController],
  providers: [FirebasePhotoService, FirebaseStorageService],
  exports: [FirebasePhotoService, FirebaseStorageService],
})
export class FirebaseModule {}
