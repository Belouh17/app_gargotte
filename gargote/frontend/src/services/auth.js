import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut as firebaseSignOut, updateProfile } from 'firebase/auth'
import { requireFirebase } from './firebase'

export async function createAccount(name, email, password) {
  if (!name) throw new Error('Le nom de l’équipe est obligatoire.')
  const { auth } = requireFirebase()
  const credential = await createUserWithEmailAndPassword(auth, email, password)
  await updateProfile(credential.user, { displayName: name })
}

export async function signIn(email, password) {
  const { auth } = requireFirebase()
  return signInWithEmailAndPassword(auth, email, password)
}

export async function signOut() {
  const { auth } = requireFirebase()
  return firebaseSignOut(auth)
}
