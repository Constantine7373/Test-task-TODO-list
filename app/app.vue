<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <ConfirmDialog
    :options="dialog"
    @answer="answer"
  />
  <AppNotifications />
</template>

<script setup lang="ts">
import AppNotifications from '~/components/AppNotifications.vue'
import ConfirmDialog from '~/components/ConfirmDialog.vue'
import { provideConfirmDialog } from '~/composables/useConfirmDialog'

const { dialog, answer } = provideConfirmDialog()
</script>
