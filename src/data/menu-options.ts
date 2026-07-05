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

export type OptionGroup = {
  group_id: string;
  group_name: string;
  selection_mode: 'single' | 'multi';
  max_select: number | null;
  required: boolean;
  items: OptionItem[];
};

export function normalizeMenuOptions(raw: unknown): OptionGroup[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw
    .filter((g): g is Record<string, unknown> => typeof g === 'object' && g !== null)
    .map((g) => {
      const groupName = String(g.group_name ?? '').trim();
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
      if (!groupName || items.length === 0) return null;
      const selectionMode = g.selection_mode === 'multi' ? 'multi' : 'single';
      return {
        group_id: String(g.group_id ?? groupName),
        group_name: groupName,
        selection_mode: selectionMode as 'single' | 'multi',
        max_select: selectionMode === 'single' ? 1 : Number(g.max_select) || null,
        required: Boolean(g.required),
        items,
      };
    })
    .filter((g): g is OptionGroup => g !== null);
}

// selected: item name → is it picked, flattened across all groups (matches
// how pub_order.py stores a flat `modifiers: string[]` on the order row).
export function modifiersSurchargeBaht(groups: OptionGroup[], selectedNames: string[]): number {
  if (groups.length === 0 || selectedNames.length === 0) return 0;
  const picked = new Set(selectedNames);
  let surcharge = 0;
  for (const group of groups) {
    for (const item of group.items) {
      if (picked.has(item.name) || picked.has(item.item_id)) {
        surcharge += item.price_delta;
      }
    }
  }
  return surcharge;
}

export function missingRequiredGroups(groups: OptionGroup[], selectedNames: string[]): string[] {
  const picked = new Set(selectedNames);
  return groups
    .filter((g) => g.required && !g.items.some((it) => picked.has(it.name)))
    .map((g) => g.group_name);
}
