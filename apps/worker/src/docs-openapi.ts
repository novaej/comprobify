// The docs site's copy of the OpenAPI document, rewritten after an API change (ADR-075).
// Usage: pnpm docs:openapi
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openApiDocsCopy } from '@comprobify/core';

const target = fileURLToPath(new URL('../../docs/api/openapi.json', import.meta.url));
writeFileSync(target, openApiDocsCopy());
console.log(`Wrote ${target}`);
