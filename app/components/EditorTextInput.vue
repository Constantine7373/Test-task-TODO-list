<template>
  <input
    ref="input"
    type="text"
    @input="onInput"
    @compositionstart="composing = true"
    @compositionend="finishComposition"
  >
</template>

<script setup lang="ts">
import type { TextEdit } from '~/utils/text-edit'
import { diffText, moveCaret } from '~/utils/text-edit'

const props = defineProps<{ value: string }>()
const emit = defineEmits<{ edit: [delta: TextEdit] }>()
const input = useTemplateRef<HTMLInputElement>('input')
let displayed = props.value
let composing = false

function render(value: string) {
  const field = input.value
  if (!field || composing) return
  displayed = value
  if (field.value === value) return
  const delta = diffText(field.value, value)
  const start = moveCaret(field.selectionStart ?? 0, delta)
  const end = moveCaret(field.selectionEnd ?? 0, delta)
  const direction = field.selectionDirection ?? 'none'
  field.value = value
  if (document.activeElement === field) field.setSelectionRange(start, end, direction)
}

onMounted(() => render(props.value))
watch(() => props.value, render)

function onInput(event?: Event) {
  const field = input.value
  if (!field || composing || (event as InputEvent | undefined)?.isComposing) return
  if (field.matches(':disabled') || field.readOnly) {
    render(props.value)
    return
  }
  const delta = diffText(displayed, field.value, field.selectionStart ?? field.value.length)
  displayed = field.value
  if (delta.length) emit('edit', delta)
}

function finishComposition() {
  composing = false
  onInput()
}
</script>
