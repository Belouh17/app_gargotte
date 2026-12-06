import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { savePushToken } from './deliveries'

let activeUserId
let listenersRegistered = false

export async function enablePushNotifications(userId) {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Les notifications push sont disponibles dans l’application Android installée.')
  }

  activeUserId = userId
  if (!listenersRegistered) {
    await PushNotifications.addListener('registration', async ({ value }) => {
      if (!activeUserId) return
      try {
        await savePushToken(activeUserId, value)
      } catch (cause) {
        console.error('Impossible d’enregistrer le jeton de notification:', cause)
      }
    })
    await PushNotifications.addListener('registrationError', ({ error }) => {
      console.error('Échec de l’enregistrement des notifications push:', error)
    })
    listenersRegistered = true
  }

  const permission = await PushNotifications.requestPermissions()
  if (permission.receive !== 'granted') throw new Error('Autorisez les notifications dans les réglages Android.')
  await PushNotifications.createChannel({
    id: 'livra-deliveries',
    name: 'Notifications de livraison',
    description: 'Nouvelles livraisons et changements de statut',
    importance: 5,
  })
  await PushNotifications.register()
}
