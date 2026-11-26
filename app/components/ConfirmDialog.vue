<template>
  <dialog
    ref="dialog"
    class="confirm-dialog"
    :aria-labelledby="messageId"
    @cancel.prevent="!options?.requireChoice && emit('answer', false)"
  >
    <p :id="messageId">
      {{ options?.message }}
    </p>
    <div class="confirm-dialog__actions">
      <Btn
        :autofocus="options?.requireChoice"
        @click="emit('answer', true)"
      >
        {{ options?.confirmText ?? 'Да' }}
      </Btn>
      <Btn
        :autofocus="!options?.requireChoice"
        @click="emit('answer', false)"
      >
        {{ options?.cancelText ?? 'Нет' }}
      </Btn>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import Btn from '~/components/buttons/Btn.vue'
import type { ConfirmDialogOptions } from '~/composables/useConfirmDialog'

const props = defineProps<{ options?: ConfirmDialogOptions }>()
const emit = defineEmits<{ answer: [confirmed: boolean] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const messageId = useId()

watchEffect(() => {
  const element = dialog.value
  const open = props.options !== undefined
  if (!element || element.open === open) return

  if (open) element.showModal()
  else element.close()
}, { flush: 'post' })
</script>

<style scoped>
.confirm-dialog {
  box-sizing: border-box;
  width: min(26rem, calc(100% - 2rem));
  padding: 1.25rem;
  border: 1px solid lightgray;
  border-radius: 0.5rem;
}

.confirm-dialog::backdrop {
  background: rgb(0 0 0 / 40%);
}

.confirm-dialog p {
  margin: 0;
  overflow-wrap: anywhere;
}

.confirm-dialog__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1rem;
}
</style>
