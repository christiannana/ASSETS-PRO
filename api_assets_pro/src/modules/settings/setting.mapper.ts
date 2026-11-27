import { SettingType } from './enums/setting-type.enum';
import { Setting } from './entities/setting.entity';

export interface SettingResponse {
  cle: string;
  valeur: unknown;
  type: SettingType;
  description: string | null;
  modifiable: boolean;
  updatedAt: Date;
}

export function toSettingResponse(setting: Setting): SettingResponse {
  return {
    cle: setting.cle,
    valeur: setting.valeur,
    type: setting.type,
    description: setting.description,
    modifiable: setting.modifiable,
    updatedAt: setting.updatedAt,
  };
}
