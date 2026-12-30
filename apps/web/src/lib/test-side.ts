import { ambienteFor, type AppEnv } from '@comprobify/core';

// Which of SRI's sides the documents go to, as the shell names it: the test copy, or a whole
// deployment that isn't production (FR-ONB-6). null on the real company in production.
export type TestSide = 'test' | 'local' | 'staging';

export function testSide(mode: 'TEST' | 'PRODUCTION', appEnv: string): TestSide | null {
  if (mode === 'TEST') return 'test';
  if (appEnv === 'local' || appEnv === 'staging') return appEnv;
  return null;
}

// Who answers the documents of a company's side here: SRI, its test service, or our simulator,
// which only a deployment that isn't production may run (ADR-014).
export type SriSide = 'production' | 'test' | 'simulator';

export function sriSide(
  mode: 'TEST' | 'PRODUCTION',
  env: { APP_ENV: AppEnv; SRI_MOCK_MODE: boolean },
): SriSide {
  if (env.SRI_MOCK_MODE) return 'simulator';
  return ambienteFor(mode, env.APP_ENV) === '2' ? 'production' : 'test';
}
