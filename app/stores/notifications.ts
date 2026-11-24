type NotificationType = 'success' | 'error'

interface Notification {
  id: number
  type: NotificationType
  message: string
}

export const useNotificationsStore = defineStore('notifications', () => {
  const notifications = ref<Notification[]>([])
  const nextId = ref(0)

  function notify(type: NotificationType, message: string) {
    notifications.value.push({ id: nextId.value++, type, message })
  }

  function dismiss(id: number) {
    notifications.value = notifications.value.filter(notification => notification.id !== id)
  }

  return { notifications, nextId, notify, dismiss }
})
