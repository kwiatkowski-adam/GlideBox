import { useState } from 'react'
import { toast } from 'sonner'
import { RotateCcw } from 'lucide-react'
import {
  NumberField,
  SettingsRow,
  SettingsSegmentedControl,
  SettingsSwitchRow
} from '@/components/settings/form-controls/SettingsFormControls'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { normalizeColor } from '@/lib/terminal/appearance/terminal-theme'
import type { GlideboxColorMode } from '../../../shared/glidebox/glidebox-config'
import { ATTENTION_GROUP } from '../../../shared/glidebox/attention-options'
import { GLIDEBOX_OPTIONS, type GlideboxOption } from '../../../shared/glidebox/glidebox-options'
import { PLUGIN_APP_THEME_TOKENS } from '../../../shared/plugins/artifacts/plugin-theme-artifact'
import { AttentionPreview } from './AttentionRing'
import { changeGlidebox } from './glidebox-install'
import { useGlideboxStore } from './glidebox-store'

function save(changes: Record<string, unknown>): void {
  // Refused while the file is broken, so a half-finished hand edit is never lost.
  void changeGlidebox(changes).catch(() =>
    toast.error('The settings file has a mistake in it. Fix it first, then change it here.')
  )
}

/** Saves when the field loses focus or Enter is pressed; emptying it goes back to the default. */
function DraftInput({
  value,
  placeholder,
  label,
  className,
  onSave
}: {
  value: string
  placeholder: string
  label: string
  className?: string
  onSave: (value: string | null) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState(value)
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setDraft(value)
  }
  const commit = (): void => {
    if (draft.trim() !== value) {
      onSave(draft.trim() || null)
    }
  }
  return (
    <Input
      aria-label={label}
      className={className}
      value={draft}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          commit()
        }
      }}
    />
  )
}

function ColorRow({
  label,
  help,
  placeholder = 'From the theme',
  value,
  onSave
}: {
  label: string
  help?: string
  placeholder?: string
  value: string
  onSave: (value: string | null) => void
}): React.JSX.Element {
  return (
    <SettingsRow
      label={label}
      description={help}
      control={
        <div className="flex items-center gap-2">
          <input
            aria-label={`${label}, colour picker`}
            type="color"
            value={normalizeColor(value, '#808080')}
            onChange={(event) => onSave(event.target.value)}
            className="h-8 w-10 rounded-md border border-input bg-transparent p-1 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-hidden"
          />
          <DraftInput
            label={label}
            className="w-32 text-xs"
            value={value}
            placeholder={placeholder}
            onSave={onSave}
          />
        </div>
      }
    />
  )
}

function OptionRow({ option }: { option: GlideboxOption }): React.JSX.Element {
  const value = useGlideboxStore((state) => state.config.options[option.key])
  const set = (next: unknown): void => save({ [option.key]: next })
  switch (option.kind) {
    case 'number':
      return (
        <NumberField
          label={option.label}
          description={[option.help, `Default: ${option.fallback}`].filter(Boolean).join(' ')}
          value={value as number | undefined}
          placeholder={String(option.fallback)}
          min={option.min}
          max={option.max}
          step={option.step}
          suffix={option.unit}
          onChange={set}
          onClear={() => set(null)}
        />
      )
    case 'switch':
      return (
        <SettingsSwitchRow
          label={option.label}
          description={option.help}
          checked={(value ?? option.fallback) as boolean}
          onChange={set}
        />
      )
    case 'choice':
      return (
        <SettingsRow
          label={option.label}
          description={option.help}
          control={
            <Select value={String(value ?? option.fallback)} onValueChange={set}>
              <SelectTrigger aria-label={option.label} className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {option.choices.map(([choice, label]) => (
                  <SelectItem key={choice} value={choice}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      )
    case 'color':
      return (
        <ColorRow
          label={option.label}
          help={option.help}
          placeholder={option.placeholder}
          value={(value as string | undefined) ?? ''}
          onSave={set}
        />
      )
    case 'text':
      return (
        <SettingsRow
          label={option.label}
          description={option.help}
          control={
            <DraftInput
              label={option.label}
              className="w-52"
              value={(value as string | undefined) ?? ''}
              placeholder={option.placeholder ?? 'Orca default'}
              onSave={set}
            />
          }
        />
      )
  }
}

/** '--worktree-sidebar-border' reads as 'Worktree sidebar border'. */
const tokenLabel = (token: string): string => {
  const words = token.slice(2).replaceAll('-', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// Why left out: Orca keeps it only so old themes load; changing it does nothing.
const COLOR_TOKENS = PLUGIN_APP_THEME_TOKENS.filter((token) => token !== '--tab-active-indicator')

function ColorsGroup(): React.JSX.Element {
  const [mode, setMode] = useState<GlideboxColorMode>('colors')
  const [filter, setFilter] = useState('')
  const colors = useGlideboxStore((state) => state.config.colors[mode])
  const shown = COLOR_TOKENS.filter((token) =>
    tokenLabel(token).toLowerCase().includes(filter.trim().toLowerCase())
  )
  return (
    <SettingsGroup
      title="Colours"
      description="On top of the theme chosen in Appearance. Empty means the theme decides."
      action={
        <SettingsSegmentedControl
          ariaLabel="Where these colours apply"
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'colors', label: 'Both' },
            { value: 'colors.light', label: 'Light' },
            { value: 'colors.dark', label: 'Dark' }
          ]}
        />
      }
    >
      <div data-settings-row="" className="py-3">
        <Input
          aria-label="Find a colour"
          placeholder="Find a colour"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      <div className="max-h-96 overflow-y-auto scrollbar-sleek">
        {shown.map((token) => (
          <ColorRow
            key={token}
            label={tokenLabel(token)}
            value={colors[token] ?? ''}
            onSave={(color) => {
              const { [token]: _previous, ...rest } = colors
              save({ [mode]: color ? { ...rest, [token]: color } : rest })
            }}
          />
        ))}
      </div>
    </SettingsGroup>
  )
}

function CustomCssGroup(): React.JSX.Element {
  const css = useGlideboxStore((state) => state.config.css)
  const [draft, setDraft] = useState(css)
  const [shown, setShown] = useState(css)
  if (css !== shown) {
    setShown(css)
    setDraft(css)
  }
  return (
    <SettingsGroup
      title="Custom CSS"
      description="For anything the options above do not cover."
      action={
        <Button
          size="sm"
          variant="outline"
          disabled={draft === css}
          onClick={() => save({ css: draft.trim() ? draft : null })}
        >
          Apply
        </Button>
      }
    >
      <div data-settings-row="" className="py-3">
        <Textarea
          aria-label="Custom CSS"
          className="min-h-32 font-mono text-xs"
          spellCheck={false}
          value={draft}
          placeholder={'.tab-group-canvas [data-flush-edges] {\n  box-shadow: none;\n}'}
          onChange={(event) => setDraft(event.target.value)}
        />
      </div>
    </SettingsGroup>
  )
}

const GROUPS = [...new Set(GLIDEBOX_OPTIONS.map((option) => option.group))]

export function GlideboxSettingsPane(): React.JSX.Element {
  const path = useGlideboxStore((state) => state.path)
  const problems = useGlideboxStore((state) => state.problems)
  const options = useGlideboxStore((state) => state.config.options)
  return (
    <div className="space-y-8">
      <SettingsGroup
        title="Settings file"
        description="Everything on this page lives in one file. Saved changes to it show at once."
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void window.api.glidebox?.reveal()}>
              Show in Finder
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={Object.keys(options).length === 0}
              onClick={() =>
                save(Object.fromEntries(Object.keys(options).map((key) => [key, null])))
              }
            >
              <RotateCcw className="size-3.5" />
              Reset layout options
            </Button>
          </div>
        }
      >
        <div data-settings-row="" className="space-y-1 py-3 text-xs">
          <p className="font-mono select-text wrap-anywhere">{path}</p>
          {problems.map((problem) => (
            <p key={problem} role="status" className="text-destructive select-text">
              {problem}
            </p>
          ))}
        </div>
      </SettingsGroup>
      {GROUPS.map((group) => (
        <SettingsGroup key={group} title={group}>
          {group === ATTENTION_GROUP ? <AttentionPreview /> : null}
          {GLIDEBOX_OPTIONS.filter((option) => option.group === group).map((option) => (
            <OptionRow key={option.key} option={option} />
          ))}
        </SettingsGroup>
      ))}
      <ColorsGroup />
      <CustomCssGroup />
    </div>
  )
}
