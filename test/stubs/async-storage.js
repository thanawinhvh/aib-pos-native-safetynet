// Minimal stand-in for AsyncStorage in node tests — settings.ts persistence noops.
const store = new Map();
module.exports = {
  getItem: async (k) => (store.has(k) ? store.get(k) : null),
  setItem: async (k, v) => void store.set(k, v),
  removeItem: async (k) => void store.delete(k),
};
