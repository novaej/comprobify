import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { personalize, PUBLIC_AGREEMENTS } from './index';

const parties = {
  operator: {
    name: 'Operadora de Pruebas',
    ruc: '1712345678001',
    address: 'Quito',
    supportEmail: 'soporte@example.com',
  },
};

const FILES = { PRIVACY: 'privacy-policy.md', TERMS: 'terms-of-service.md' } as const;

describe('the legal texts', () => {
  it('fills the public texts with the operator alone, since no company reads them there', async () => {
    for (const type of PUBLIC_AGREEMENTS) {
      const text = await readFile(new URL(`./texts/${FILES[type]}`, import.meta.url), 'utf8');
      const filled = personalize(text, parties, null);
      expect(filled).toContain('Operadora de Pruebas');
      expect(filled).not.toContain('{{');
    }
  });

  it('refuses a company placeholder without a company', () => {
    expect(() => personalize('Entre {{operador.nombre}} y {{cliente.ruc}}', parties, null)).toThrow(
      'Unknown placeholder {{cliente.ruc}}',
    );
    expect(
      personalize('{{cliente.razonSocial}}', parties, {
        legalName: 'Tienda',
        ruc: '0991234567001',
      }),
    ).toBe('Tienda');
  });
});
