const { initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { getMessaging } = require('firebase-admin/messaging')
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore')

initializeApp()

async function notifyTeams(title, body, deliveryId) {
  const users = await getFirestore().collection('users').get()
  const tokens = [...new Set(users.docs.flatMap((user) => user.data().pushTokens ?? []))]
  if (tokens.length === 0) return

  for (let index = 0; index < tokens.length; index += 500) {
    const batch = tokens.slice(index, index + 500)
    await getMessaging().sendEachForMulticast({
      tokens: batch,
      notification: { title, body },
      data: { deliveryId },
      android: {
        priority: 'high',
        notification: { channelId: 'livra-deliveries' },
      },
    })
  }
}

exports.notifyNewDelivery = onDocumentCreated(
  { document: 'deliveries/{deliveryId}', region: 'europe-west1' },
  async (event) => {
    const delivery = event.data?.data()
    if (!delivery) return
    await notifyTeams(
      'Nouvelle livraison',
      `${delivery.clientName} · ${delivery.address}`,
      event.params.deliveryId,
    )
  },
)

exports.notifyDeliveryStatus = onDocumentUpdated(
  { document: 'deliveries/{deliveryId}', region: 'europe-west1' },
  async (event) => {
    const before = event.data?.before.data()
    const after = event.data?.after.data()
    if (!before || !after || before.status === after.status) return

    const statusLabels = {
      pending: 'À préparer',
      in_transit: 'En livraison',
      delivered: 'Livrée',
      failed: 'Échec de livraison',
    }
    await notifyTeams(
      'Statut de livraison mis à jour',
      `${after.clientName} · ${statusLabels[after.status] ?? after.status}`,
      event.params.deliveryId,
    )
  },
)
