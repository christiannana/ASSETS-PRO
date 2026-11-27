import { campaignSequenceKey, formatCampaignCode } from './campaign-code';

describe('campaign code', () => {
  it('builds the yearly sequence key', () => {
    expect(campaignSequenceKey(2026)).toBe('INV-2026');
  });

  it('pads the sequence to three digits', () => {
    expect(formatCampaignCode(2026, 1)).toBe('INV-2026-001');
    expect(formatCampaignCode(2026, 42)).toBe('INV-2026-042');
    expect(formatCampaignCode(2031, 999)).toBe('INV-2031-999');
  });

  it('widens past 999 instead of truncating', () => {
    expect(formatCampaignCode(2026, 1000)).toBe('INV-2026-1000');
    expect(formatCampaignCode(2026, 12345)).toBe('INV-2026-12345');
  });
});
