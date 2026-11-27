import { Repository } from 'typeorm';
import { Setting } from './entities/setting.entity';
import { SettingsService } from './settings.service';

describe('SettingsService', () => {
  const findOne = jest.fn();
  const service = new SettingsService({
    findOne,
  } as unknown as Repository<Setting>);

  beforeEach(() => {
    findOne.mockReset();
    service.invalidate();
  });

  it('reads a value once and serves it from the cache', async () => {
    findOne.mockResolvedValue({ id: '1', valeur: 'XAF' });
    await expect(service.get('devise_defaut')).resolves.toBe('XAF');
    await expect(service.get('devise_defaut')).resolves.toBe('XAF');
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it('caches missing keys too and reloads after invalidation', async () => {
    findOne.mockResolvedValue(null);
    await expect(service.get('inconnu')).resolves.toBeUndefined();
    await service.get('inconnu');
    expect(findOne).toHaveBeenCalledTimes(1);

    service.invalidate('inconnu');
    findOne.mockResolvedValue({ id: '2', valeur: 3 });
    await expect(service.get('inconnu')).resolves.toBe(3);
  });

  it('falls back when a numeric setting is missing or invalid', async () => {
    findOne.mockResolvedValueOnce({ id: '1', valeur: 30 });
    await expect(
      service.getPositiveNumber('duree_verrouillage_connexion_min', 15),
    ).resolves.toBe(30);

    service.invalidate();
    findOne.mockResolvedValueOnce({ id: '1', valeur: 'quinze' });
    await expect(
      service.getPositiveNumber('duree_verrouillage_connexion_min', 15),
    ).resolves.toBe(15);

    service.invalidate();
    findOne.mockResolvedValueOnce(null);
    await expect(
      service.getPositiveNumber('duree_verrouillage_connexion_min', 15),
    ).resolves.toBe(15);
  });
});
