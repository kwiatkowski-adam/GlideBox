import { DropdownMenuLabel } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'

/** Says what picking an agent from the list will do. */
export function SendMenuHeading({
  mode,
  referring
}: {
  mode: 'send' | 'add-to-chat'
  referring: boolean
}): React.JSX.Element {
  const t = useTranslate()
  if (referring) {
    return <DropdownMenuLabel>Refer to agent</DropdownMenuLabel>
  }
  return (
    <DropdownMenuLabel>
      {mode === 'add-to-chat'
        ? t('components.native-chat.addSelectionToChat', 'Add to chat')
        : t('auto.components.editor.ReviewNotesSendMenuContent.03378aea75', 'Send notes to')}
    </DropdownMenuLabel>
  )
}
