import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ASSET_CODE_MESSAGE,
  ASSET_CODE_PATTERN,
  normalizeAssetCode,
} from '../../../common/assets/codes';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';
import { ToBoolean, TrimToNull } from '../../../common/validation/transformers';
import { AssetNature } from '../../asset-families/enums/asset-nature.enum';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { BarcodeType } from '../../barcodes/enums/barcode-type.enum';
import { AssetCondition, AssetStatus } from '../enums/asset.enums';

function toStatusList(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    return value.split(',').filter((item) => item.length > 0);
  }
  return value;
}

export class AssetsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  categorieId?: string;

  @IsOptional()
  @IsUUID()
  familleId?: string;

  @IsOptional()
  @IsEnum(AssetNature)
  nature?: AssetNature;

  @IsOptional()
  @IsUUID()
  fournisseurId?: string;

  @IsOptional()
  @IsUUID()
  siteId?: string;

  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @IsOptional()
  @IsUUID()
  emplacementId?: string;

  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @IsOptional()
  @IsUUID()
  centreCoutId?: string;

  @IsOptional()
  @Transform(({ value }) => toStatusList(value))
  @IsEnum(AssetStatus, { each: true })
  statut?: AssetStatus[];

  @IsOptional()
  @IsEnum(AssetCondition)
  etat?: AssetCondition;

  @IsOptional()
  @IsString()
  dateAcquisitionDu?: string;

  @IsOptional()
  @IsString()
  dateAcquisitionAu?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  valeurMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  valeurMax?: number;

  @IsOptional()
  @IsUUID()
  createdBy?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  avecCodeBarre?: boolean;
}

export class CreateAssetDto {
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? normalizeAssetCode(value) : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Le code du bien est requis.' })
  @MaxLength(40)
  @Matches(ASSET_CODE_PATTERN, { message: ASSET_CODE_MESSAGE })
  codeBien!: string;

  @IsString()
  @MaxLength(255)
  designation!: string;

  @IsUUID()
  categorieId!: string;

  @IsUUID()
  emplacementId!: string;

  @IsString()
  dateAcquisition!: string;

  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value,
  )
  @IsNumber()
  @Min(0)
  valeurAcquisition!: number;

  @IsOptional()
  @IsEnum(AssetCondition)
  etat?: AssetCondition;

  @IsOptional()
  @IsEnum(AssetStatus)
  statut?: AssetStatus;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  devise?: string;

  @IsOptional()
  @IsUUID()
  serviceId?: string | null;

  @IsOptional()
  @IsUUID()
  centreCoutId?: string | null;

  @IsOptional()
  @IsUUID()
  responsableId?: string | null;

  @IsOptional()
  @IsUUID()
  fournisseurId?: string | null;

  @IsOptional()
  @IsUUID()
  bienParentId?: string | null;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  @Matches(/^https?:\/\/\S+$/i, {
    message: 'L’URL de la photo doit commencer par http:// ou https://.',
  })
  urlPhoto?: string | null;

  @IsOptional()
  @IsString()
  marque?: string | null;

  @IsOptional()
  @IsString()
  modele?: string | null;

  @IsOptional()
  @IsString()
  numeroSerie?: string | null;

  @IsOptional()
  @IsString()
  numeroFacture?: string | null;

  @IsOptional()
  @IsString()
  numeroBonCommande?: string | null;

  @IsOptional()
  @IsString()
  dateMiseEnService?: string | null;

  @IsOptional()
  @IsString()
  garantieFin?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  valeurResiduelle?: number;

  @IsOptional()
  @IsEnum(DepreciationMethod)
  modeAmortissement?: DepreciationMethod;

  @IsOptional()
  @IsInt()
  @Min(1)
  dureeAmortissementMois?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  tauxAmortissement?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  coefficientDegressif?: number | null;

  @IsOptional()
  attributsSpecifiques?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  genererCodeBarre?: boolean;
}

export class UpdateAssetDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  designation?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(2000)
  @Matches(/^https?:\/\/\S+$/i, {
    message: 'L’URL de la photo doit commencer par http:// ou https://.',
  })
  urlPhoto?: string | null;

  @IsOptional()
  @IsUUID()
  categorieId?: string;

  @IsOptional()
  @IsEnum(AssetCondition)
  etat?: AssetCondition;

  @IsOptional()
  @IsEnum(AssetStatus)
  statut?: AssetStatus;

  @IsOptional()
  @IsUUID()
  emplacementId?: string | null;

  @IsOptional()
  @IsUUID()
  serviceId?: string | null;

  @IsOptional()
  @IsUUID()
  centreCoutId?: string | null;

  @IsOptional()
  @IsUUID()
  responsableId?: string | null;

  @IsOptional()
  @IsUUID()
  fournisseurId?: string | null;

  @IsOptional()
  @IsUUID()
  bienParentId?: string | null;

  @IsOptional()
  @IsString()
  marque?: string | null;

  @IsOptional()
  @IsString()
  modele?: string | null;

  @IsOptional()
  @IsString()
  numeroSerie?: string | null;

  @IsOptional()
  @IsString()
  numeroFacture?: string | null;

  @IsOptional()
  @IsString()
  numeroBonCommande?: string | null;

  @IsOptional()
  @IsString()
  dateAcquisition?: string;

  @IsOptional()
  @IsString()
  dateMiseEnService?: string | null;

  @IsOptional()
  @IsString()
  garantieFin?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  valeurAcquisition?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  valeurResiduelle?: number;

  @IsOptional()
  @IsString()
  devise?: string;

  @IsOptional()
  @IsEnum(DepreciationMethod)
  modeAmortissement?: DepreciationMethod;

  @IsOptional()
  @IsInt()
  @Min(1)
  dureeAmortissementMois?: number | null;

  @IsOptional()
  @IsNumber()
  tauxAmortissement?: number | null;

  @IsOptional()
  @IsNumber()
  coefficientDegressif?: number | null;

  @IsOptional()
  attributsSpecifiques?: Record<string, unknown>;
}

export class ExitAssetDto {
  @IsEnum(AssetStatus)
  statut!: AssetStatus;

  @IsString()
  dateSortie!: string;

  @IsString()
  @MaxLength(500)
  motifSortie!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  valeurCession?: number;

  @IsInt()
  @Min(1)
  version!: number;
}

export class CancelExitDto {
  @IsInt()
  @Min(1)
  version!: number;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class HistoryQueryDto extends PaginationQueryDto {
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

export class GenerateBarcodeBatchDto {
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  bienIds?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => AssetsQueryDto)
  filtres?: AssetsQueryDto;

  @IsOptional()
  @IsEnum(BarcodeType)
  type?: BarcodeType;

  /** Nombre maximum de biens sans code à traiter. Absent : le lot complet, plafonné à 1 000. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limite?: number;
}

export class IssueBarcodeDto {
  @IsOptional()
  @IsEnum(BarcodeType)
  type?: BarcodeType;

  @IsOptional()
  @IsBoolean()
  remplacer?: boolean;

  @IsOptional()
  @IsString()
  valeur?: string;
}
