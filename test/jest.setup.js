// client.ts fails loudly at import time when EXPO_PUBLIC_API_KEY is unset
// (deliberate — see AGENTS.md). Tests never hit the network, so any value works.
process.env.EXPO_PUBLIC_API_KEY = 'test-only-key';
