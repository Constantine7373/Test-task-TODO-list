<template>
  <dialog
    ref="dialog"
    class="confirm-dialog"
    :aria-labelledby="messageId"
    @cancel.prevent="cancel"
  >
    <p :id="messageId">
      {{ message }}
    </p>
    <div class="confirm-dialog__actions">
      <Btn @click="runAction(confirmAction)">
        {{ confirmText }}
      </Btn>
      <Btn
        autofocus
        @click="cancel"
      >
        {{ cancelText }}
      </Btn>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import Btn from '~/components/buttons/Btn.vue'

type DialogAction = () => void | Promise<void>

const props = withDefaults(defineProps<{
  message: string
  confirmText?: string
  cancelText?: string
  confirmAction: DialogAction
  cancelAction?: DialogAction
}>(), {
  confirmText: 'Да',
  cancelText: 'Нет',
})

const open = defineModel<boolean>({ required: true })
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const messageId = useId()

watchEffect(() => {
  const element = dialog.value
  if (!element || element.open === open.value) return

  if (open.value) element.showModal()
  else element.close()
}, { flush: 'post' })

function runAction(action?: DialogAction) {
  if (!open.value) return

  try {
    return action?.()
  }
  finally {
    open.value = false
  }
}

function cancel() {
  return runAction(props.cancelAction)
}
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
