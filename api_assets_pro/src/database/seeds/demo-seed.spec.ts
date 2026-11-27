import { assertDemoSeedAllowed, DemoSeedError } from './demo-seed';

describe('assertDemoSeedAllowed', () => {
  it('refuse la production sans option explicite', () => {
    expect(() => assertDemoSeedAllowed('production', false)).toThrow(
      DemoSeedError,
    );
    expect(() => assertDemoSeedAllowed('production', true)).not.toThrow();
    expect(() => assertDemoSeedAllowed('development', false)).not.toThrow();
    expect(() => assertDemoSeedAllowed('test', false)).not.toThrow();
  });
});
