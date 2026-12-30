import { describe, expect, it } from 'vitest';
import { sriSide, testSide } from './test-side';

// FR-ONB-6: the stripe and tab mark every screen whose documents go to SRI's test side.
describe('testSide', () => {
  it('marks the test copy on every deployment', () => {
    expect(testSide('TEST', 'production')).toBe('test');
    expect(testSide('TEST', 'local')).toBe('test');
  });

  it('marks the real company on a deployment that is not production', () => {
    expect(testSide('PRODUCTION', 'local')).toBe('local');
    expect(testSide('PRODUCTION', 'staging')).toBe('staging');
  });

  it('leaves the real company in production unmarked', () => {
    expect(testSide('PRODUCTION', 'production')).toBeNull();
  });
});

describe('sriSide', () => {
  const real = { SRI_MOCK_MODE: false };

  it('names the simulator whenever it answers, whatever the company’s side', () => {
    for (const APP_ENV of ['local', 'staging'] as const)
      for (const mode of ['TEST', 'PRODUCTION'] as const)
        expect(sriSide(mode, { APP_ENV, SRI_MOCK_MODE: true })).toBe('simulator');
  });

  it('is SRI’s test service for the test copy, and for everything outside production', () => {
    expect(sriSide('TEST', { APP_ENV: 'production', ...real })).toBe('test');
    expect(sriSide('PRODUCTION', { APP_ENV: 'local', ...real })).toBe('test');
    expect(sriSide('PRODUCTION', { APP_ENV: 'staging', ...real })).toBe('test');
  });

  it('is SRI’s production only for a live company in production', () => {
    expect(sriSide('PRODUCTION', { APP_ENV: 'production', ...real })).toBe('production');
  });
});
