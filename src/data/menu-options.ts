// Client-side port of aib_v2's menu_options.py so the POS can show item
// modifiers (spice level, protein, etc.) and price them the same way the
// customer-facing ordering flow already does — without needing a backend
// change. The staff `/api/orders` endpoint doesn't accept structured options
// (it hardcodes an empty options column), so selected modifiers travel as a
// comma-joined string in `notes` instead, matching how pub_order.py already
// encodes them for the kitchen ticket.

export type OptionItem = {
  item_id: string;
  name: string;
  price_delta: number; // baht
};

export type SelectionMode = 'single' | 'multi' | 'quantity';

export type OptionGroup = {
  group_id: string;
  group_name: string;
  selection_mode: SelectionMode;
  max_select: number | null;
  required: boolean;
  items: OptionItem[];
  // Display suffix for 'quantity' groups only, e.g. "เม็ด" for a chili count.
  unit?: string;
};

export function normalizeMenuOptions(raw: unknown): OptionGroup[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw
    .filter((g): g is Record<string, unknown> => typeof g === 'object' && g !== null)
    .map((g): OptionGroup | null => {
      const rawGroupName = String(g.group_name ?? '').trim();
      if (!rawGroupName) return null;
      const items = Array.isArray(g.items)
        ? g.items
            .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null)
            .map((it) => ({
              item_id: String(it.item_id ?? it.name ?? ''),
              name: String(it.name ?? '').trim(),
              price_delta: Number(it.price_delta ?? 0) || 0,
            }))
            .filter((it) => it.name)
        : [];
      if (items.length === 0) return null;

      // aib_v2's own menu_options.normalize_menu_options (run server-side on
      // every PATCH /api/menu) only knows selection_mode single/multi, so a
      // "quantity" mode never survives a round trip. Detect it by convention
      // instead: every item name is a bare number (our seeded presets), with
      // the display unit tucked into "Label (unit)" — group_name passes
      // through the backend untouched, so it's the one field we can smuggle
      // extra info through.
      const isQuantityGroup = items.every((it) => /^\d+$/.test(it.name));
      if (isQuantityGroup) {
        const unitMatch = rawGroupName.match(/\(([^)]+)\)\s*$/);
        return {
          group_id: String(g.group_id ?? rawGroupName),
          group_name: unitMatch ? rawGroupName.slice(0, unitMatch.index).trim() : rawGroupName,
          selection_mode: 'quantity',
          max_select: 1,
          required: Boolean(g.required),
          items,
          unit: unitMatch?.[1],
        };
      }

      const selectionMode: SelectionMode = g.selection_mode === 'multi' ? 'multi' : 'single';
      return {
        group_id: String(g.group_id ?? rawGroupName),
        group_name: rawGroupName,
        selection_mode: selectionMode,
        max_select: selectionMode === 'multi' ? Number(g.max_select) || null : 1,
        required: Boolean(g.required),
        items,
      };
    })
    .filter((g): g is OptionGroup => g !== null);
}

// picked: group_name → the selected display strings for that group (matches
// what the modal stores; quantity groups store a single "N unit" string).
export function modifiersSurchargeBaht(groups: OptionGroup[], picked: Record<string, string[]>): number {
  let surcharge = 0;
  for (const group of groups) {
    if (group.selection_mode === 'quantity') continue; // no per-unit pricing yet
    const selected = new Set(picked[group.group_name] ?? []);
    for (const item of group.items) {
      if (selected.has(item.name) || selected.has(item.item_id)) {
        surcharge += item.price_delta;
      }
    }
  }
  return surcharge;
}

export function missingRequiredGroups(groups: OptionGroup[], picked: Record<string, string[]>): string[] {
  return groups
    .filter((g) => g.required)
    .filter((g) => {
      const values = picked[g.group_name] ?? [];
      if (g.selection_mode === 'quantity') {
        const n = parseInt(values[0] ?? '', 10);
        return !(Number.isFinite(n) && n > 0);
      }
      return values.length === 0;
    })
    .map((g) => g.group_name);
}
