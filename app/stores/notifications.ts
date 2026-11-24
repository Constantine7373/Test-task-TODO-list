type NotificationType = 'success' | 'error'

interface Notification {
  id: number
  type: NotificationType
  message: string
}

const notificationDuration = 5000

export const useNotificationsStore = defineStore('notifications', () => {
  const notifications = ref<Notification[]>([])
  const nextId = ref(0)
  const dismissTimers = new Map<number, ReturnType<typeof setTimeout>>()

  function notify(type: NotificationType, message: string) {
    const id = nextId.value++
    notifications.value.push({ id, type, message })
    if (import.meta.client) {
      dismissTimers.set(id, setTimeout(() => dismiss(id), notificationDuration))
    }
  }

  function dismiss(id: number) {
    clearTimeout(dismissTimers.get(id))
    dismissTimers.delete(id)
    notifications.value = notifications.value.filter(notification => notification.id !== id)
  }

  onScopeDispose(() => {
    dismissTimers.forEach(timer => clearTimeout(timer))
    dismissTimers.clear()
  })

  return { notifications, nextId, notify, dismiss }
})
