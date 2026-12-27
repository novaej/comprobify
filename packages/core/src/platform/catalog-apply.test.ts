import { describe, expect, it } from 'vitest';
import { catalogChanges } from './catalog-apply';
import { LAUNCH_PLANS } from './launch-catalog';

const state = (plans: Parameters<typeof catalogChanges>[0]['plans']) => ({ modules: [], plans });
const plan = (key: string, modules: string[], limits: [string, number | null][]) => ({
  key,
  nameEs: key,
  nameEn: key,
  status: 'PUBLISHED' as const,
  selfService: true,
  modules: modules.map((module) => ({ key: module, removesAt: null })),
  limits: limits.map(([limit, value]) => ({
    key: limit,
    value,
    pendingValue: null,
    pendingFrom: null,
  })),
});

describe('the launch catalog', () => {
  const target = [
    {
      key: 'STARTER',
      modules: ['INVOICING', 'CREDIT_NOTES'],
      limits: { DOCUMENT_QUOTA: 150, USERS: 2 },
      price: '6.90',
    },
  ];

  it('lists only what differs: modules, limits and prices', () => {
    const changes = catalogChanges(
      state([
        plan(
          'STARTER',
          ['INVOICING', 'BRANDING'],
          [
            ['DOCUMENT_QUOTA', 50],
            ['USERS', 2],
          ],
        ),
      ]),
      [
        {
          thing: { kind: 'PLAN', planKey: 'STARTER', amount: '6.90' },
          label: 'plan STARTER',
          to: '6.90',
          from: '9.90',
        },
        { thing: { kind: 'SEAT', amount: '3.00' }, label: 'extra user', to: '3.00', from: '3' },
      ],
      target,
    );
    expect(changes).toEqual([
      { kind: 'MODULE_ADD', plan: 'STARTER', module: 'CREDIT_NOTES' },
      { kind: 'MODULE_REMOVE', plan: 'STARTER', module: 'BRANDING' },
      { kind: 'LIMIT', plan: 'STARTER', feature: 'DOCUMENT_QUOTA', from: 50, to: 150 },
      {
        kind: 'PRICE',
        thing: { kind: 'PLAN', planKey: 'STARTER', amount: '6.90' },
        label: 'plan STARTER',
        from: '9.90',
        to: '6.90',
      },
    ]);
  });

  it('never removes the base module, and names a plan the database lacks', () => {
    expect(
      catalogChanges(
        state([plan('STARTER', ['INVOICING'], [])]),
        [],
        [
          { key: 'STARTER', modules: [], limits: {}, price: '1.00' },
          { key: 'GONE', modules: [], limits: {}, price: '1.00' },
        ],
      ),
    ).toEqual([{ kind: 'MISSING_PLAN', plan: 'GONE' }]);
  });

  it('puts every SRI document type in every plan', () => {
    for (const entry of LAUNCH_PLANS)
      expect(entry.modules).toEqual(
        expect.arrayContaining(['INVOICING', 'CREDIT_NOTES', 'DELIVERY_GUIDES']),
      );
  });
});
