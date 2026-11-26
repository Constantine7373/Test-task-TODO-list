<template>
  <TransitionGroup
    name="notification"
    tag="div"
    class="notifications"
    role="log"
    aria-label="Уведомления"
  >
    <div
      v-for="notification in notifications"
      :key="notification.id"
      class="notification"
      :class="`notification--${notification.type}`"
    >
      <p>{{ notification.message }}</p>
      <button
        type="button"
        aria-label="Закрыть уведомление"
        @click="notificationStore.dismiss(notification.id)"
      >
        ×
      </button>
    </div>
  </TransitionGroup>
</template>

<script setup lang="ts">
import { useNotificationsStore } from '~/stores/notifications'

const notificationStore = useNotificationsStore()
const { notifications } = storeToRefs(notificationStore)
</script>

<style scoped>
.notifications {
  position: fixed;
  inset-block-end: 1rem;
  inset-block-end: max(1rem, env(safe-area-inset-bottom));
  inset-inline: 0;
  z-index: 1000;
  display: grid;
  gap: 0.5rem;
  width: min(24rem, calc(100% - 2rem));
  margin-inline: auto;
  max-height: calc(100vh - 2rem);
  max-height: calc(100dvh - 2rem);
  overflow-y: auto;
  pointer-events: none;
}

.notification {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid currentColor;
  border-radius: 0.5rem;
  pointer-events: auto;
}

.notification--success {
  color: #14532d;
  background: #f0fdf4;
}

.notification--error {
  color: #7f1d1d;
  background: #fef2f2;
}

.notification-leave-active {
  transition: opacity 250ms ease-out;
  pointer-events: none;
}

.notification-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .notification-leave-active {
    transition: none;
  }
}

.notification p {
  margin: 0;
  overflow-wrap: anywhere;
}

.notification button {
  flex: 0 0 auto;
  width: 2.75rem;
  height: 2.75rem;
  border: 0;
  border-radius: 0.25rem;
  background: transparent;
  color: inherit;
  font-size: 1.25rem;
  cursor: pointer;
}

.notification button:hover {
  background: #0001;
}
</style>
