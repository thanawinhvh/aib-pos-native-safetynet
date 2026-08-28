/**
 * Characterization tests for src/data/menu-options.ts.
 * Documents CURRENT behaviour — do NOT modify production code.
 */

import { normalizeMenuOptions, modifiersSurchargeBaht, missingRequiredGroups } from '../menu-options';
import type { OptionGroup } from '../menu-options';

// ─── helpers ────────────────────────────────────────────────────────────────

function rawGroup(overrides: Record<string, unknown> = {}) {
  return {
    group_id: 'g1',
    group_name: 'Spice Level',
    selection_mode: 'single',
    required: false,
    items: [
      { item_id: 'i1', name: 'Mild', price_delta: 0 },
      { item_id: 'i2', name: 'Hot', price_delta: 10 },
    ],
    ...overrides,
  };
}

// ─── normalizeMenuOptions ────────────────────────────────────────────────────

describe('normalizeMenuOptions', () => {
  test('empty array returns []', () => {
    expect(normalizeMenuOptions([])).toEqual([]);
  });

  test('null input returns []', () => {
    expect(normalizeMenuOptions(null)).toEqual([]);
  });

  test('non-array object returns []', () => {
    expect(normalizeMenuOptions({ group_name: 'x', items: [] })).toEqual([]);
  });

  test('undefined returns []', () => {
    expect(normalizeMenuOptions(undefined)).toEqual([]);
  });

  test('string returns []', () => {
    expect(normalizeMenuOptions('bad')).toEqual([]);
  });

  test('filters out null entries in array', () => {
    const result = normalizeMenuOptions([null, rawGroup()]);
    expect(result).toHaveLength(1);
    expect(result[0].group_name).toBe('Spice Level');
  });

  test('filters out non-object entries in array', () => {
    const result = normalizeMenuOptions([42, 'str', rawGroup()]);
    expect(result).toHaveLength(1);
  });

  test('filters out groups with no group_name', () => {
    const result = normalizeMenuOptions([rawGroup({ group_name: '' }), rawGroup()]);
    expect(result).toHaveLength(1);
    expect(result[0].group_name).toBe('Spice Level');
  });

  test('filters out groups with whitespace-only group_name', () => {
    const result = normalizeMenuOptions([rawGroup({ group_name: '   ' })]);
    expect(result).toHaveLength(0);
  });

  test('filters out groups with no valid items', () => {
    const result = normalizeMenuOptions([rawGroup({ items: [] })]);
    expect(result).toHaveLength(0);
  });

  test('filters out groups whose items all lack a name', () => {
    const result = normalizeMenuOptions([
      rawGroup({ items: [{ item_id: 'x', name: '', price_delta: 0 }] }),
    ]);
    expect(result).toHaveLength(0);
  });

  test('single mode (default when selection_mode absent)', () => {
    const g = rawGroup({ selection_mode: undefined });
    const result = normalizeMenuOptions([g]);
    expect(result[0].selection_mode).toBe('single');
    expect(result[0].max_select).toBe(1);
  });

  test('single mode explicit', () => {
    const result = normalizeMenuOptions([rawGroup({ selection_mode: 'single' })]);
    expect(result[0].selection_mode).toBe('single');
    expect(result[0].max_select).toBe(1);
  });

  test('multi mode (selection_mode: "multi")', () => {
    const result = normalizeMenuOptions([rawGroup({ selection_mode: 'multi' })]);
    expect(result[0].selection_mode).toBe('multi');
  });

  test('multi mode max_select uses field value', () => {
    const result = normalizeMenuOptions([rawGroup({ selection_mode: 'multi', max_select: 3 })]);
    expect(result[0].max_select).toBe(3);
  });

  test('multi mode max_select defaults to null when absent', () => {
    const result = normalizeMenuOptions([rawGroup({ selection_mode: 'multi', max_select: undefined })]);
    expect(result[0].max_select).toBeNull();
  });

  test('quantity detection: all-numeric item names → selection_mode "quantity"', () => {
    const g = rawGroup({
      group_name: 'Chili Count (เม็ด)',
      items: [
        { item_id: 'q0', name: '0', price_delta: 0 },
        { item_id: 'q1', name: '1', price_delta: 0 },
        { item_id: 'q3', name: '3', price_delta: 0 },
      ],
    });
    const result = normalizeMenuOptions([g]);
    expect(result[0].selection_mode).toBe('quantity');
  });

  test('quantity group: unit extracted from "(unit)" suffix in group_name', () => {
    const g = rawGroup({
      group_name: 'Chili Count (เม็ด)',
      items: [
        { item_id: 'q1', name: '1', price_delta: 0 },
        { item_id: 'q2', name: '2', price_delta: 0 },
      ],
    });
    const result = normalizeMenuOptions([g]);
    expect(result[0].unit).toBe('เม็ด');
    expect(result[0].group_name).toBe('Chili Count');
  });

  test('quantity group: group_name without "(unit)" suffix → unit is undefined', () => {
    const g = rawGroup({
      group_name: 'NumChili',
      items: [
        { item_id: 'q1', name: '1', price_delta: 0 },
        { item_id: 'q3', name: '3', price_delta: 0 },
      ],
    });
    const result = normalizeMenuOptions([g]);
    expect(result[0].unit).toBeUndefined();
    expect(result[0].group_name).toBe('NumChili');
  });

  test('quantity group: max_select forced to 1', () => {
    const g = rawGroup({
      group_name: 'Qty',
      items: [
        { item_id: 'q0', name: '0', price_delta: 0 },
        { item_id: 'q5', name: '5', price_delta: 0 },
      ],
    });
    const result = normalizeMenuOptions([g]);
    expect(result[0].max_select).toBe(1);
  });

  test('item_id falls back to item name when item_id field missing', () => {
    const g = rawGroup({
      items: [{ name: 'FallbackName', price_delta: 5 }], // no item_id field
    });
    const result = normalizeMenuOptions([g]);
    expect(result[0].items[0].item_id).toBe('FallbackName');
  });

  test('price_delta NaN coerces to 0', () => {
    const g = rawGroup({
      items: [{ item_id: 'i1', name: 'Option', price_delta: 'not-a-number' }],
    });
    const result = normalizeMenuOptions([g]);
    // Number('not-a-number') = NaN; NaN || 0 = 0
    expect(result[0].items[0].price_delta).toBe(0);
  });

  test('price_delta 0 string coerces to 0 (falsy || 0 path)', () => {
    // FINDING: `Number('0') || 0` → `0 || 0` → 0 — correct, but note any falsy
    // numeric string (like '0') goes through the || branch, not just NaN.
    const g = rawGroup({
      items: [{ item_id: 'i1', name: 'Free', price_delta: '0' }],
    });
    const result = normalizeMenuOptions([g]);
    expect(result[0].items[0].price_delta).toBe(0);
  });

  test('required flag propagates correctly (true)', () => {
    const result = normalizeMenuOptions([rawGroup({ required: true })]);
    expect(result[0].required).toBe(true);
  });

  test('required flag propagates correctly (false)', () => {
    const result = normalizeMenuOptions([rawGroup({ required: false })]);
    expect(result[0].required).toBe(false);
  });

  test('required flag: truthy non-boolean coerces to true via Boolean()', () => {
    const result = normalizeMenuOptions([rawGroup({ required: 1 })]);
    expect(result[0].required).toBe(true);
  });

  test('group_id falls back to group_name when group_id missing', () => {
    const g = rawGroup({ group_id: undefined });
    const result = normalizeMenuOptions([g]);
    expect(result[0].group_id).toBe('Spice Level');
  });
});

// ─── modifiersSurchargeBaht ───────────────────────────────────────────────────

describe('modifiersSurchargeBaht', () => {
  const groups: OptionGroup[] = [
    {
      group_id: 'g1',
      group_name: 'Spice',
      selection_mode: 'single',
      max_select: 1,
      required: false,
      items: [
        { item_id: 'i1', name: 'Mild', price_delta: 0 },
        { item_id: 'i2', name: 'Hot', price_delta: 20 },
        { item_id: 'i3', name: 'Extra Hot', price_delta: 30 },
      ],
    },
    {
      group_id: 'g2',
      group_name: 'Protein',
      selection_mode: 'multi',
      max_select: null,
      required: false,
      items: [
        { item_id: 'p1', name: 'Chicken', price_delta: 0 },
        { item_id: 'p2', name: 'Beef', price_delta: 50 },
      ],
    },
    {
      group_id: 'q1',
      group_name: 'Chili',
      selection_mode: 'quantity',
      max_select: 1,
      required: false,
      unit: 'เม็ด',
      items: [
        { item_id: 'c1', name: '1', price_delta: 5 },
        { item_id: 'c3', name: '3', price_delta: 15 },
      ],
    },
  ];

  test('basic match by item name: "Hot" → +20', () => {
    const surcharge = modifiersSurchargeBaht(groups, { Spice: ['Hot'] });
    expect(surcharge).toBe(20);
  });

  test('match by item_id when item_id is passed instead of name', () => {
    const surcharge = modifiersSurchargeBaht(groups, { Spice: ['i3'] });
    // 'i3' matches item_id for Extra Hot (price_delta=30)
    expect(surcharge).toBe(30);
  });

  test('quantity group is always skipped (no per-unit pricing yet)', () => {
    // Even if Chili group has price_delta, quantity groups are skipped
    const surcharge = modifiersSurchargeBaht(groups, { Chili: ['3 เม็ด'], Spice: ['Mild'] });
    expect(surcharge).toBe(0);
  });

  test('multiple groups: spice + protein', () => {
    const surcharge = modifiersSurchargeBaht(groups, { Spice: ['Hot'], Protein: ['Beef'] });
    expect(surcharge).toBe(70); // 20 + 50
  });

  test('no matching selection → 0', () => {
    const surcharge = modifiersSurchargeBaht(groups, {});
    expect(surcharge).toBe(0);
  });

  test('unrecognised item name → 0', () => {
    const surcharge = modifiersSurchargeBaht(groups, { Spice: ['Unknown'] });
    expect(surcharge).toBe(0);
  });

  test('multi selection: both items selected in a group', () => {
    const surcharge = modifiersSurchargeBaht(groups, { Protein: ['Chicken', 'Beef'] });
    expect(surcharge).toBe(50); // Chicken=0, Beef=50
  });

  test('empty groups array → 0', () => {
    expect(modifiersSurchargeBaht([], { Spice: ['Hot'] })).toBe(0);
  });
});

// ─── missingRequiredGroups ────────────────────────────────────────────────────

describe('missingRequiredGroups', () => {
  const singleRequired: OptionGroup = {
    group_id: 'g1',
    group_name: 'Size',
    selection_mode: 'single',
    max_select: 1,
    required: true,
    items: [
      { item_id: 's1', name: 'Small', price_delta: 0 },
      { item_id: 's2', name: 'Large', price_delta: 20 },
    ],
  };

  const qtyRequired: OptionGroup = {
    group_id: 'q1',
    group_name: 'Chili',
    selection_mode: 'quantity',
    max_select: 1,
    required: true,
    unit: 'เม็ด',
    items: [
      { item_id: 'c0', name: '0', price_delta: 0 },
      { item_id: 'c3', name: '3', price_delta: 0 },
    ],
  };

  const optionalGroup: OptionGroup = {
    group_id: 'g2',
    group_name: 'Notes',
    selection_mode: 'multi',
    max_select: null,
    required: false,
    items: [{ item_id: 'n1', name: 'No MSG', price_delta: 0 }],
  };

  test('required single group with no selection → returned in missing list', () => {
    expect(missingRequiredGroups([singleRequired], {})).toEqual(['Size']);
  });

  test('required single group with selection → not missing', () => {
    expect(missingRequiredGroups([singleRequired], { Size: ['Small'] })).toEqual([]);
  });

  test('required quantity group with valid positive number → not missing', () => {
    expect(missingRequiredGroups([qtyRequired], { Chili: ['3'] })).toEqual([]);
  });

  test('required quantity group with 0 → missing (0 is not > 0)', () => {
    // FINDING: quantity=0 is treated as missing even though 0 is a valid item name
    expect(missingRequiredGroups([qtyRequired], { Chili: ['0'] })).toEqual(['Chili']);
  });

  test('required quantity group with no value → missing', () => {
    expect(missingRequiredGroups([qtyRequired], {})).toEqual(['Chili']);
  });

  test('required quantity group with "3 เม็ด" → NOT missing (parseInt stops at first non-digit)', () => {
    // FINDING: parseInt('3 เม็ด', 10) = 3 (not NaN) because parseInt stops at the first non-numeric
    // character. So passing the full display string "3 เม็ด" is treated as n=3 → satisfies required.
    // This means the unit-suffix format from the quantity modal works correctly with missingRequiredGroups.
    expect(missingRequiredGroups([qtyRequired], { Chili: ['3 เม็ด'] })).toEqual([]);
  });

  test('optional group skipped regardless of selection', () => {
    expect(missingRequiredGroups([optionalGroup], {})).toEqual([]);
  });

  test('mixed required/optional: only required missing ones returned', () => {
    const groups = [singleRequired, optionalGroup];
    expect(missingRequiredGroups(groups, {})).toEqual(['Size']);
  });

  test('all required groups satisfied → empty array', () => {
    const groups = [singleRequired, qtyRequired];
    const picked = { Size: ['Large'], Chili: ['3'] };
    expect(missingRequiredGroups(groups, picked)).toEqual([]);
  });

  test('empty groups array → empty result', () => {
    expect(missingRequiredGroups([], {})).toEqual([]);
  });
});
