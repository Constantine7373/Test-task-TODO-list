<template>
  <NuxtLink
    v-if="to !== undefined"
    :to="to"
    :class="['btn', `_${type}`]"
  >
    <slot />
  </NuxtLink>
  <button
    v-else
    type="button"
    :class="['btn', `_${type}`]"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
import type { NuxtLinkProps } from '#app'

withDefaults(defineProps<{
  type?: 'common' | 'primary' | 'critical'
  to?: NuxtLinkProps['to']
}>(), {
  type: 'common',
})
</script>

<style lang="scss">
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-block-size: 2.75rem;
  min-inline-size: 2.75rem;
  max-inline-size: 100%;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  background: var(--surface);
  color: var(--text);
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  cursor: pointer;

  &:enabled:hover,
  &:any-link:hover {
    background: var(--page);
  }

  &._critical {
    color: var(--danger);
  }

  &._primary {
    border-color: var(--accent);
    background: var(--accent);
    color: white;

    &:enabled:hover,
    &:any-link:hover {
      background: var(--accent-hover);
    }
  }

  &:disabled {
    opacity: 0.65;
    cursor: default;
  }
}
</style>
