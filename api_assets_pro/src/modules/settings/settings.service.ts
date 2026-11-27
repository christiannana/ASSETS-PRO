import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Setting } from './entities/setting.entity';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

/** Read access to the `parametres` table, cached in memory for one minute per key. */
@Injectable()
export class SettingsService {
  static readonly CACHE_TTL_MS = 60_000;

  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @InjectRepository(Setting)
    private readonly settings: Repository<Setting>,
  ) {}

  /** Value of the setting, or `undefined` when the key does not exist. */
  async get<T = unknown>(cle: string): Promise<T | undefined> {
    const cached = this.cache.get(cle);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as T | undefined;
    }
    const setting = await this.settings.findOne({
      where: { cle },
      select: { id: true, valeur: true },
    });
    const value = setting?.valeur;
    this.cache.set(cle, {
      value,
      expiresAt: Date.now() + SettingsService.CACHE_TTL_MS,
    });
    return value as T | undefined;
  }

  /** Numeric setting; falls back to `fallback` when missing or not a positive finite number. */
  async getPositiveNumber(cle: string, fallback: number): Promise<number> {
    const value = await this.get(cle);
    return typeof value === 'number' && Number.isFinite(value) && value > 0
      ? value
      : fallback;
  }

  invalidate(cle?: string): void {
    if (cle === undefined) {
      this.cache.clear();
    } else {
      this.cache.delete(cle);
    }
  }
}
