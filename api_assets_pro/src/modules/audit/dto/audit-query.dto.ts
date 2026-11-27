import { IsEnum, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { AuditAction } from '../enums/audit-action.enum';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AuditQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  bienId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE, {
    message: 'La date « du » doit être au format AAAA-MM-JJ.',
  })
  du?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE, {
    message: 'La date « au » doit être au format AAAA-MM-JJ.',
  })
  au?: string;
}
