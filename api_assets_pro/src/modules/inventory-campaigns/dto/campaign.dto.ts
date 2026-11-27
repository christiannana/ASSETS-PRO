import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import {
  ToBoolean,
  ToList,
  Trim,
  TrimToNull,
} from '../../../common/validation/transformers';
import { AssetCondition } from '../../assets/enums/asset.enums';
import {
  CampaignRole,
  CampaignStatus,
  InventoryLineStatus,
} from '../enums/inventory.enums';

export const MAX_BATCH_SCANS = 200;
export const MAX_SCOPE_ENTRIES = 200;
export const MAX_AGENT_ENTRIES = 500;
export const MAX_APPLIED_LINES = 5000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_MESSAGE = 'La date doit être au format AAAA-MM-JJ.';

export class CampaignScopeInputDto {
  @IsUUID()
  siteId!: string;

  @IsOptional()
  @IsUUID()
  localisationId?: string | null;

  @IsOptional()
  @IsUUID()
  zoneId?: string | null;
}

export class CampaignAgentInputDto {
  @IsUUID()
  userId!: string;

  @IsOptional()
  @IsUUID()
  zoneId?: string | null;

  @IsEnum(CampaignRole)
  roleCampagne!: CampaignRole;
}

export class ReplaceScopesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SCOPE_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => CampaignScopeInputDto)
  perimetres!: CampaignScopeInputDto[];
}

export class ReplaceAgentsDto {
  @IsArray()
  @ArrayMaxSize(MAX_AGENT_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => CampaignAgentInputDto)
  agents!: CampaignAgentInputDto[];
}

export class CreateCampaignDto {
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  libelle!: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsString()
  @Matches(ISO_DATE, { message: ISO_DATE_MESSAGE })
  dateDebut!: string;

  @IsString()
  @Matches(ISO_DATE, { message: ISO_DATE_MESSAGE })
  dateFin!: string;

  @IsUUID()
  responsableId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SCOPE_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => CampaignScopeInputDto)
  perimetres?: CampaignScopeInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_AGENT_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => CampaignAgentInputDto)
  agents?: CampaignAgentInputDto[];
}

export class UpdateCampaignDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  libelle?: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE, { message: ISO_DATE_MESSAGE })
  dateDebut?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE, { message: ISO_DATE_MESSAGE })
  dateFin?: string;

  @IsOptional()
  @IsUUID()
  responsableId?: string;
}

/** Body of `demarrer`. */
export class CampaignActionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class CloseCampaignDto extends CampaignActionDto {
  @IsOptional()
  @IsBoolean()
  forcer?: boolean;
}

export class CancelCampaignDto extends CampaignActionDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  motif?: string | null;
}

/** One scan; also the shape of each element of a batch. */
export class ScanDto {
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  codeBarre!: string;

  @IsUUID()
  emplacementConstateId!: string;

  @IsOptional()
  @IsEnum(AssetCondition)
  etatConstate?: AssetCondition | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  commentaire?: string | null;
}

export class BatchScanDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ScanDto)
  scans!: ScanDto[];
}

export class ValidateGapDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  commentaire?: string | null;
}

export class ApplyGapsDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_APPLIED_LINES)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ligneIds?: string[];
}

export class CampaignsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ToList()
  @IsEnum(CampaignStatus, { each: true })
  statut?: CampaignStatus[];

  @IsOptional()
  @IsUUID()
  responsableId?: string;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;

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

export class LinesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @ToList()
  @IsEnum(InventoryLineStatus, { each: true })
  statut?: InventoryLineStatus[];

  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  ecartValide?: boolean;
}

export class GapsQueryDto extends LinesQueryDto {}
