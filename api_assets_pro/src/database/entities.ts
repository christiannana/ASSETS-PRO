import { AssetCategory } from '../modules/asset-categories/entities/asset-category.entity';
import { AssetFamily } from '../modules/asset-families/entities/asset-family.entity';
import { AssetDocument } from '../modules/assets/entities/asset-document.entity';
import { Asset } from '../modules/assets/entities/asset.entity';
import { AssetAuditLog } from '../modules/audit/entities/asset-audit-log.entity';
import { PasswordResetToken } from '../modules/auth/entities/password-reset-token.entity';
import { RefreshToken } from '../modules/auth/entities/refresh-token.entity';
import { Barcode } from '../modules/barcodes/entities/barcode.entity';
import { CostCenter } from '../modules/cost-centers/entities/cost-center.entity';
import { DepartmentCostCenter } from '../modules/departments/entities/department-cost-center.entity';
import { Department } from '../modules/departments/entities/department.entity';
import { AssetDepreciation } from '../modules/depreciation/entities/asset-depreciation.entity';
import { Document } from '../modules/documents/entities/document.entity';
import { ImportJob } from '../modules/import-export/entities/import-job.entity';
import { CampaignAgent } from '../modules/inventory-campaigns/entities/campaign-agent.entity';
import { CampaignDocument } from '../modules/inventory-campaigns/entities/campaign-document.entity';
import { CampaignScope } from '../modules/inventory-campaigns/entities/campaign-scope.entity';
import { InventoryCampaign } from '../modules/inventory-campaigns/entities/inventory-campaign.entity';
import { InventoryLine } from '../modules/inventory-campaigns/entities/inventory-line.entity';
import { Location } from '../modules/locations/entities/location.entity';
import { Place } from '../modules/places/entities/place.entity';
import { Permission } from '../modules/roles/entities/permission.entity';
import { RolePermission } from '../modules/roles/entities/role-permission.entity';
import { Role } from '../modules/roles/entities/role.entity';
import { Setting } from '../modules/settings/entities/setting.entity';
import { Site } from '../modules/sites/entities/site.entity';
import { Supplier } from '../modules/suppliers/entities/supplier.entity';
import { TransferDocument } from '../modules/transfers/entities/transfer-document.entity';
import { TransferLine } from '../modules/transfers/entities/transfer-line.entity';
import { Transfer } from '../modules/transfers/entities/transfer.entity';
import { UserRole } from '../modules/users/entities/user-role.entity';
import { UserSite } from '../modules/users/entities/user-site.entity';
import { User } from '../modules/users/entities/user.entity';
import { Zone } from '../modules/zones/entities/zone.entity';
import { CodeSequence } from './entities/code-sequence.entity';

export const ENTITIES = [
  // Security
  User,
  Role,
  Permission,
  RefreshToken,
  PasswordResetToken,
  // Places
  Site,
  Location,
  Zone,
  Place,
  // Organisation
  Department,
  CostCenter,
  Supplier,
  // Assets
  AssetFamily,
  AssetCategory,
  Asset,
  Barcode,
  Document,
  // Transfers
  Transfer,
  TransferLine,
  // Inventory
  InventoryCampaign,
  CampaignScope,
  CampaignAgent,
  InventoryLine,
  // Join tables
  AssetDocument,
  TransferDocument,
  CampaignDocument,
  UserRole,
  RolePermission,
  UserSite,
  DepartmentCostCenter,
  // Others
  AssetDepreciation,
  AssetAuditLog,
  ImportJob,
  Setting,
  CodeSequence,
];
