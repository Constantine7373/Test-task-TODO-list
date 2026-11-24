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
    :class="['btn', `_${type}`]"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
import type { NuxtLinkProps } from '#app'

withDefaults(defineProps<{
  type?: 'common' | 'critical'
  to?: NuxtLinkProps['to']
}>(), {
  type: 'common',
})
</script>

<style lang="scss">
a.btn {
  display: inline-block;
  color: inherit;
  text-decoration: none;
}

.btn {
  padding: 4px 8px;
  border: 1px solid;
  border-radius: 8px;
  background: none;
  box-shadow: none;
  cursor: pointer;

  &._common {
    border-color: black;
  }

  &._critical {
    color: red;
    border-color: red;
  }

  &:active {
    box-shadow: inset 2px 2px 4px 0;
  }
}
</style>
