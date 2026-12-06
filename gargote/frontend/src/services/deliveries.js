import { addDoc, arrayUnion, collection, doc, getFirestore, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { requireFirebase } from './firebase'

const MAX_PROOF_SIZE = 5 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
let firestore

function getServices() {
  const { app, auth } = requireFirebase()
  firestore ??= getFirestore(app)
  return { app, auth, db: firestore }
}

export function subscribeDeliveries(onItems, onError) {
  const { db } = getServices()
  const deliveriesQuery = query(collection(db, 'deliveries'), orderBy('createdAt', 'desc'))
  return onSnapshot(
    deliveriesQuery,
    (snapshot) => onItems(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
    onError,
  )
}

export async function createDelivery({ clientName, phone, address, notes, amount }) {
  const { auth, db } = getServices()
  if (!clientName || !phone || !address) {
    throw new Error('Le nom, le téléphone et l’adresse du destinataire sont obligatoires.')
  }
  if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
    throw new Error('Le montant à encaisser doit être un nombre positif.')
  }

  return addDoc(collection(db, 'deliveries'), {
    clientName,
    phone,
    address,
    notes,
    amount,
    status: 'pending',
    createdBy: auth.currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    proofUrl: null,
    proofPath: null,
    deliveredAt: null,
  })
}

export async function updateDeliveryStatus(deliveryId, status, proofFile) {
  const { app, auth, db } = getServices()
  const deliveryRef = doc(db, 'deliveries', deliveryId)
  const updates = { status, updatedAt: serverTimestamp() }
  let uploadedRef
  let removeUploadedProof

  if (status === 'delivered') {
    if (!proofFile) throw new Error('Ajoutez une photo pour confirmer la livraison.')
    if (!IMAGE_TYPES.includes(proofFile.type)) throw new Error('Choisissez une image JPG, PNG ou WebP.')
    if (proofFile.size > MAX_PROOF_SIZE) throw new Error('La photo ne doit pas dépasser 5 Mo.')

    const extension = proofFile.type.split('/')[1].replace('jpeg', 'jpg')
    const proofPath = `delivery-proofs/${deliveryId}/${auth.currentUser.uid}/${crypto.randomUUID()}.${extension}`
    const storageSdk = await import('firebase/storage')
    const storage = storageSdk.getStorage(app)
    uploadedRef = storageSdk.ref(storage, proofPath)
    removeUploadedProof = storageSdk.deleteObject
    await storageSdk.uploadBytes(uploadedRef, proofFile, { contentType: proofFile.type })
    updates.proofUrl = await storageSdk.getDownloadURL(uploadedRef)
    updates.proofPath = proofPath
    updates.deliveredAt = serverTimestamp()
  }

  try {
    await updateDoc(deliveryRef, updates)
  } catch (cause) {
    if (uploadedRef) await removeUploadedProof(uploadedRef)
    throw cause
  }
}

export async function savePushToken(userId, token) {
  const { db } = getServices()
  await setDoc(doc(db, 'users', userId), {
    pushTokens: arrayUnion(token),
    updatedAt: serverTimestamp(),
  }, { merge: true })
}
