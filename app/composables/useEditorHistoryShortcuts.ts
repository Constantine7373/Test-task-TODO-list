import type { Ref } from 'vue'

export function useEditorHistoryShortcuts(
  editor: Readonly<Ref<HTMLElement | null>>,
  dialogOpen: Readonly<Ref<boolean>>,
  travel: (direction: 'undo' | 'redo') => void,
) {
  function onHistoryKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || !event.ctrlKey || event.altKey || event.metaKey) return
    if (event.code !== 'KeyZ' && event.key.toLowerCase() !== 'z') return
    if (dialogOpen.value || !(event.target instanceof Node)) return
    if (!editor.value?.contains(event.target) && event.target !== document.body && event.target !== document.documentElement) return
    event.preventDefault()
    // Команда попадёт в тот же порт сразу за вводом, даже если состояние кнопок ещё в пути.
    travel(event.shiftKey ? 'redo' : 'undo')
  }

  onMounted(() => window.addEventListener('keydown', onHistoryKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onHistoryKey))
}
