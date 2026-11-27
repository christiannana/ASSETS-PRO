import { Injectable } from '@nestjs/common';
import {
  DepreciationParameterError,
  parseCoefficientBands,
  parseProrata,
} from '../../common/depreciation/depreciation-params';
import { unprocessable } from '../../common/referentials/http';
import { SETTING_KEYS } from '../settings/setting-keys';
import { SettingsService } from '../settings/settings.service';
import { CalculationParameters } from './depreciation-asset';

/** Reads and validates the settings that drive the calculation. */
@Injectable()
export class DepreciationParametersService {
  constructor(private readonly settings: SettingsService) {}

  /** Throws a 422 `PARAMETRE_INVALIDE` when a setting cannot be used. */
  async load(): Promise<CalculationParameters> {
    const [prorata, coefficients] = await Promise.all([
      this.settings.get(SETTING_KEYS.AMORTISSEMENT_PRORATA),
      this.settings.get(SETTING_KEYS.COEFFICIENTS_DEGRESSIFS),
    ]);
    try {
      return {
        prorata: parseProrata(prorata),
        bands: parseCoefficientBands(coefficients),
      };
    } catch (error) {
      if (error instanceof DepreciationParameterError) {
        throw unprocessable(error.message, { code: 'PARAMETRE_INVALIDE' });
      }
      throw error;
    }
  }
}
