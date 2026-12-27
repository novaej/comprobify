import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { openApiDocsCopy } from './openapi';
import { problemStatus } from './problems';

// ADR-075: the docs site draws the API reference from a copy of the OpenAPI document and lists
// the error codes with their statuses. Both are held to the API here.
const docsApi = (file: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../../apps/docs/api/${file}`, import.meta.url)),
    'utf8',
  );

describe('the docs site', () => {
  it('has the OpenAPI document as the API serves it', () => {
    expect(docsApi('openapi.json'), 'run pnpm docs:openapi').toBe(openApiDocsCopy());
  });

  it("gives each error code the API's status", () => {
    const codes = JSON.parse(docsApi('errors.json')) as { code: string; status: number }[];
    for (const { code, status } of codes)
      expect(`${code} ${status}`).toBe(`${code} ${problemStatus(code)}`);
  });
});
