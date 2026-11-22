<template>
  <button :class="['btn', `_${type}`]">
    <slot />
  </button>
</template>

<script setup lang="ts">
import type { RouteLocationAsRelativeGeneric, RouteLocationAsPathGeneric } from 'vue-router';

withDefaults(defineProps<{
  type?: 'common' | 'critical'
  to?: string | RouteLocationAsRelativeGeneric | RouteLocationAsPathGeneric
}>(),{
  type: 'common'
})
</script>

<style lang="scss">
.btn {
  padding: 4px 8px;
  border: 1px solid;
  border-radius: 8px;
  background: none;
  box-shadow: none;

  &_common {
    border-color: black;
  }

  &_critical {
    border-color: red;
  }

  &:active {
    box-shadow: inset 2px 2px 0 2px;
  }
}
</style>