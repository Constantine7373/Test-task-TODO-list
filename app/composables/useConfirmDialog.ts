import type { InjectionKey, ShallowRef } from 'vue'
import { computed, inject, onScopeDispose, provide, shallowRef } from 'vue'

export interface ConfirmDialogOptions {
  message: string
  confirmText?: string
  cancelText?: string
  critical?: boolean
  requireChoice?: boolean
  closeOnAnswer?: boolean
  confirmAction: () => void | Promise<void>
  cancelAction?: () => void | Promise<void>
}

const dialogKey: InjectionKey<ShallowRef<ConfirmDialogOptions | undefined>> = Symbol('confirmDialog')

export function provideConfirmDialog() {
  const dialog = shallowRef<ConfirmDialogOptions>()
  provide(dialogKey, dialog)

  function answer(confirmed: boolean) {
    const options = dialog.value
    if (!options) return

    if (options.closeOnAnswer !== false) dialog.value = undefined
    return confirmed ? options.confirmAction() : options.cancelAction?.()
  }

  return { dialog, answer }
}

export function useConfirmDialog() {
  const provided = inject(dialogKey)
  if (!provided) throw new Error('ConfirmDialog provider is missing')

  const dialog = provided
  const isOpen = computed(() => dialog.value !== undefined)
  let current: ConfirmDialogOptions | undefined

  function open(options: ConfirmDialogOptions) {
    current = options
    dialog.value = options
  }

  function close() {
    if (dialog.value === current) dialog.value = undefined
    current = undefined
  }

  onScopeDispose(close)

  return { isOpen, open, close }
}
