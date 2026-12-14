import { createReadStream, existsSync } from 'node:fs';
import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { localPhotoFile } from './firebase-photo.service';

/** Serves a photo stored on this machine before uploads went only to Firebase. */
@Controller('photos')
export class LocalPhotoController {
  @Get(':name')
  serve(@Param('name') name: string, @Res() response: Response): void {
    let file: string;
    try {
      file = localPhotoFile(name);
    } catch {
      throw new NotFoundException('Photo introuvable.');
    }
    if (!existsSync(file)) {
      throw new NotFoundException('Photo introuvable.');
    }
    response.type(name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    response.setHeader('Cache-Control', 'private, max-age=86400');
    createReadStream(file).pipe(response);
  }
}
