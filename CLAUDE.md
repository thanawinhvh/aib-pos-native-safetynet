# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

- `npm start` — start the Expo dev server (press `i` for iOS simulator, `a` for Android, `w` for web)
- `npm run ios` / `npm run android` / `npm run web` — start directly on a platform
- `npm run lint` — ESLint via `expo lint`
- No test runner is configured.
- `npm run reset-project` — moves the starter code to `app-example/` and creates a blank `app/`. Destructive to the current layout; don't run it unless explicitly asked.

## Architecture

Expo SDK 57 / React Native 0.86 / React 19 app using **expo-router** file-based routing (entry point is `expo-router/entry` in package.json). Routes live in `src/app/` — `index.tsx` (Home), `explore.tsx` (Explore), `_layout.tsx` (root layout). Typed routes and the React Compiler are enabled via `experiments` in app.json.

**Tab navigation is component-driven, not directory-driven.** The root layout renders `AppTabs`, which has two platform implementations:
- `src/components/app-tabs.tsx` — native (iOS/Android), uses `NativeTabs` from `expo-router/unstable-native-tabs` for real system tab bars
- `src/components/app-tabs.web.tsx` — web, uses the headless `Tabs`/`TabList`/`TabTrigger` primitives from `expo-router/ui` with custom styling

The `.web.tsx`/`.web.ts` suffix pattern is used throughout for platform splits (`animated-icon`, `use-color-scheme`). When changing one side, check whether the other needs the same change.

**Theming:** `src/constants/theme.ts` defines `Colors` (light/dark), `Fonts` (per-platform), and the `ThemeColor` type. Components consume theme via `ThemedText`/`ThemedView` (`src/components/`) and the `use-theme`/`use-color-scheme` hooks rather than hardcoding colors.

**Path aliases** (tsconfig.json): `@/*` → `src/*`, `@/assets/*` → `assets/*`.
