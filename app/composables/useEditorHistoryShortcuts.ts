import type { Ref } from 'vue'

/** Подключает сочетания отмены и повтора на время жизни редактора. */
export function useEditorHistoryShortcuts(
  editor: Readonly<Ref<HTMLElement | null>>,
  dialogOpen: Readonly<Ref<boolean>>,
  travel: (direction: 'undo' | 'redo') => void,
) {
  /** Передаёт подходящее сочетание в историю редактора и подавляет встроенную отмену браузера. */
  function onHistoryKey(event: KeyboardEvent) {
    // Во время составного ввода (IME) клавиатурой управляет метод ввода.
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey
      || event.ctrlKey === event.metaKey) return
    // Физическая клавиша Z позволяет использовать сочетание и в русской раскладке.
    if (event.code !== 'KeyZ' && event.key.toLowerCase() !== 'z') return
    if (dialogOpen.value || !(event.target instanceof Node)) return
    // При отсутствии фокуса в конкретном поле событие может прийти от body или корня документа.
    if (!editor.value?.contains(event.target) && event.target !== document.body && event.target !== document.documentElement) return
    event.preventDefault()
    // Команда попадёт в тот же порт сразу за вводом, даже если состояние кнопок ещё в пути.
    travel(event.shiftKey ? 'redo' : 'undo')
  }

  onMounted(() => window.addEventListener('keydown', onHistoryKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onHistoryKey))
}
