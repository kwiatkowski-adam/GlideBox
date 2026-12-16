import { useMemo } from 'react'
import { create } from 'zustand'
import {
  EMPTY_GLIDEBOX_CONFIG,
  glideboxValue,
  type GlideboxSnapshot,
  type GlideboxValue
} from '../../../shared/glidebox/glidebox-config'

export const useGlideboxStore = create<GlideboxSnapshot>(() => ({
  path: '',
  config: EMPTY_GLIDEBOX_CONFIG,
  problems: []
}))

export function glideboxSetting<T extends GlideboxValue>(key: string): T {
  return glideboxValue<T>(useGlideboxStore.getState().config, key)
}

export function useGlideboxSetting<T extends GlideboxValue>(key: string): T {
  return useGlideboxStore((state) => glideboxValue<T>(state.config, key))
}

/** The colours set for this mode, or null when the theme decides them all. */
export function useOwnColors(dark: boolean): Record<string, string> | null {
  const colors = useGlideboxStore((state) => state.config.colors)
  return useMemo(() => {
    const own = { ...colors.colors, ...colors[dark ? 'colors.dark' : 'colors.light'] }
    return Object.keys(own).length > 0 ? own : null
  }, [colors, dark])
}

export const useTabBarOnTop = (): boolean => useGlideboxSetting<string>('tabBar.side') === 'top'

/** Whether a group's tabs run top to bottom. Only the main window follows the side setting (glidebox.css). */
export function isVerticalTabBar(groupId: string): boolean {
  const side = glideboxSetting<string>('tabBar.side')
  return (
    (side === 'left' || side === 'right') &&
    document.querySelector(
      `.tab-group-canvas [data-tab-group-strip-id="${CSS.escape(groupId)}"]`
    ) !== null
  )
}
