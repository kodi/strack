import { useSyncExternalStore } from "react";
import { themeStore, type ThemeStoreSnapshot } from "@/lib/theme";

export function useTheme(): ThemeStoreSnapshot {
  return useSyncExternalStore(themeStore.subscribe, themeStore.getSnapshot, themeStore.getSnapshot);
}
