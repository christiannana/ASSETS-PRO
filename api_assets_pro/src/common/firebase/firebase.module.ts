import { Global, Module } from '@nestjs/common';
import { SettingsModule } from '../../modules/settings/settings.module';
import { FirebasePhotoService } from './firebase-photo.service';

@Global()
@Module({
  imports: [SettingsModule],
  providers: [FirebasePhotoService],
  exports: [FirebasePhotoService],
})
export class FirebaseModule {}
