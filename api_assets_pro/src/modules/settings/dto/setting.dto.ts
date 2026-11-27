import {
  IsDefined,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

export class SettingsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/^[a-z0-9_]+$/, {
    message:
      'La recherche de clé ne contient que des minuscules, des chiffres et « _ ».',
  })
  cle?: string;
}

export class UpdateSettingDto {
  @IsDefined({ message: 'La valeur est obligatoire.' })
  valeur!: unknown;
}
