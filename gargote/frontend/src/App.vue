<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, firebaseConfigured } from './services/firebase'
import { createAccount, signIn, signOut } from './services/auth'

const user = ref(null)
const deliveries = ref([])
const loading = ref(true)
const submitting = ref(false)
const authMode = ref('login')
const activeFilter = ref('all')
const selectedId = ref(null)
const showCreateForm = ref(false)
const message = ref('')
const error = ref('')
const authForm = ref({ name: '', email: '', password: '' })
const deliveryForm = ref({ clientName: '', phone: '', address: '', notes: '', amount: '' })
const proofFile = ref(null)
const proofPreview = ref('')
let unsubscribeAuth
let unsubscribeDeliveries

const selectedDelivery = computed(
  () => deliveries.value.find((delivery) => delivery.id === selectedId.value) ?? null,
)

const filteredDeliveries = computed(() => {
  if (activeFilter.value === 'all') return deliveries.value
  return deliveries.value.filter((delivery) => delivery.status === activeFilter.value)
})

const counts = computed(() => ({
  all: deliveries.value.length,
  pending: deliveries.value.filter((delivery) => delivery.status === 'pending').length,
  in_transit: deliveries.value.filter((delivery) => delivery.status === 'in_transit').length,
  delivered: deliveries.value.filter((delivery) => delivery.status === 'delivered').length,
}))

onMounted(() => {
  if (!firebaseConfigured) {
    loading.value = false
    error.value = 'Firebase n’est pas configuré. Complétez le fichier frontend/.env avant de démarrer.'
    return
  }

  unsubscribeAuth = onAuthStateChanged(
    auth,
    async (currentUser) => {
      user.value = currentUser
      error.value = ''
      if (unsubscribeDeliveries) unsubscribeDeliveries()
      if (!currentUser) {
        deliveries.value = []
        loading.value = false
        return
      }

      loading.value = true
      try {
        const { subscribeDeliveries } = await import('./services/deliveries')
        if (user.value?.uid !== currentUser.uid) return
        unsubscribeDeliveries = subscribeDeliveries(
          (items) => {
            deliveries.value = items
            loading.value = false
          },
          (cause) => {
            error.value = cause.message
            loading.value = false
          },
        )
      } catch (cause) {
        error.value = cause.message
        loading.value = false
      }
    },
    (cause) => {
      error.value = cause.message
      loading.value = false
    },
  )
})

onUnmounted(() => {
  unsubscribeAuth?.()
  unsubscribeDeliveries?.()
  if (proofPreview.value) URL.revokeObjectURL(proofPreview.value)
})

async function submitAuth() {
  error.value = ''
  submitting.value = true
  try {
    if (authMode.value === 'register') {
      await createAccount(authForm.value.name.trim(), authForm.value.email.trim(), authForm.value.password)
    } else {
      await signIn(authForm.value.email.trim(), authForm.value.password)
    }
    authForm.value.password = ''
  } catch (cause) {
    error.value = cause.message
  } finally {
    submitting.value = false
  }
}

async function logOut() {
  error.value = ''
  try {
    await signOut()
  } catch (cause) {
    error.value = cause.message
  }
}

async function submitDelivery() {
  error.value = ''
  message.value = ''
  submitting.value = true
  try {
    const { createDelivery } = await import('./services/deliveries')
    await createDelivery({
      clientName: deliveryForm.value.clientName.trim(),
      phone: deliveryForm.value.phone.trim(),
      address: deliveryForm.value.address.trim(),
      notes: deliveryForm.value.notes.trim(),
      amount: deliveryForm.value.amount === '' ? null : Number(deliveryForm.value.amount),
    })
    deliveryForm.value = { clientName: '', phone: '', address: '', notes: '', amount: '' }
    showCreateForm.value = false
    message.value = 'La livraison a été ajoutée.'
  } catch (cause) {
    error.value = cause.message
  } finally {
    submitting.value = false
  }
}

function chooseProof(event) {
  const file = event.target.files?.[0] ?? null
  if (proofPreview.value) URL.revokeObjectURL(proofPreview.value)
  proofFile.value = file
  proofPreview.value = file ? URL.createObjectURL(file) : ''
  error.value = ''
}

async function changeStatus(status) {
  if (!selectedDelivery.value) return
  error.value = ''
  message.value = ''
  submitting.value = true
  try {
    const { updateDeliveryStatus } = await import('./services/deliveries')
    await updateDeliveryStatus(selectedDelivery.value.id, status, proofFile.value)
    proofFile.value = null
    if (proofPreview.value) URL.revokeObjectURL(proofPreview.value)
    proofPreview.value = ''
    message.value = status === 'delivered'
      ? 'Livraison confirmée avec sa photo de preuve.'
      : 'Le statut de la livraison a été mis à jour.'
  } catch (cause) {
    error.value = cause.message
  } finally {
    submitting.value = false
  }
}

async function activateNotifications() {
  error.value = ''
  message.value = ''
  try {
    const { enablePushNotifications } = await import('./services/notifications')
    await enablePushNotifications(user.value.uid)
    message.value = 'Les notifications sont activées sur cet appareil.'
  } catch (cause) {
    error.value = cause.message
  }
}

function formatDate(timestamp) {
  if (!timestamp?.toDate) return 'À l’instant'
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp.toDate())
}

function formatAmount(amount) {
  if (amount === null || amount === undefined) return ''
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'MGA', maximumFractionDigits: 0 }).format(amount)
}

function statusLabel(status) {
  return {
    pending: 'À préparer',
    in_transit: 'En livraison',
    delivered: 'Livrée',
    failed: 'Échec',
  }[status] ?? status
}
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="#" aria-label="Livra, accueil" @click.prevent="selectedId = null">
        <span class="brand-mark">L</span>
        <span>livra<span class="brand-period">.</span></span>
      </a>
      <div v-if="user" class="user-menu">
        <button class="notification-button" type="button" @click="activateNotifications">
          <span aria-hidden="true">◉</span> Notifications
        </button>
        <span class="user-email">{{ user.displayName || user.email }}</span>
        <button class="icon-button" type="button" aria-label="Se déconnecter" @click="logOut">↗</button>
      </div>
    </header>

    <main v-if="!firebaseConfigured" class="center-panel">
      <p class="notice notice-error">{{ error }}</p>
    </main>

    <main v-else-if="loading" class="center-panel">
      <div class="loader" />
      <p>Chargement de Livra…</p>
    </main>

    <main v-else-if="!user" class="auth-layout">
      <section class="auth-intro">
        <div class="eyebrow"><span class="live-dot" /> VOTRE LIVRAISON, ENFIN MAÎTRISÉE</div>
        <h1>Chaque colis<br>au bon endroit<span class="brand-period">.</span></h1>
        <p>Suivez vos livraisons, tenez vos clients informés et confirmez chaque remise avec une photo.</p>
        <div class="auth-points">
          <span><b>01</b> Suivi en temps réel</span>
          <span><b>02</b> Preuve photo sécurisée</span>
          <span><b>03</b> Notifications instantanées</span>
        </div>
      </section>
      <section class="auth-card">
        <div class="eyebrow">ESPACE ÉQUIPE</div>
        <h2>{{ authMode === 'login' ? 'Ravi de vous revoir' : 'Créer votre compte' }}</h2>
        <p class="muted">{{ authMode === 'login' ? 'Connectez-vous pour gérer vos livraisons.' : 'Inscrivez votre équipe pour commencer.' }}</p>
        <form class="form-stack" @submit.prevent="submitAuth">
          <label v-if="authMode === 'register'" class="field">
            <span>Nom de l’équipe</span>
            <input v-model="authForm.name" autocomplete="organization" required placeholder="Ex. Livraisons Analakely">
          </label>
          <label class="field">
            <span>Adresse e-mail</span>
            <input v-model="authForm.email" type="email" autocomplete="email" required placeholder="vous@entreprise.mg">
          </label>
          <label class="field">
            <span>Mot de passe</span>
            <input v-model="authForm.password" type="password" :autocomplete="authMode === 'login' ? 'current-password' : 'new-password'" minlength="6" required placeholder="6 caractères minimum">
          </label>
          <p v-if="error" class="notice notice-error">{{ error }}</p>
          <button class="button button-primary button-wide" :disabled="submitting">
            {{ submitting ? 'Connexion…' : authMode === 'login' ? 'Se connecter' : 'Créer mon compte' }}
            <span aria-hidden="true">→</span>
          </button>
        </form>
        <p class="auth-switch">
          {{ authMode === 'login' ? 'Pas encore de compte ?' : 'Vous avez déjà un compte ?' }}
          <button type="button" @click="authMode = authMode === 'login' ? 'register' : 'login'; error = ''">
            {{ authMode === 'login' ? 'Créer un compte' : 'Se connecter' }}
          </button>
        </p>
      </section>
    </main>

    <main v-else class="workspace">
      <div class="page-heading">
        <div>
          <div class="eyebrow"><span class="live-dot" /> CENTRE DE CONTRÔLE</div>
          <h1>Bonjour{{ user.displayName ? `, ${user.displayName}` : '' }}<span class="brand-period">.</span></h1>
          <p class="muted">Voici l’activité de vos livraisons aujourd’hui.</p>
        </div>
        <button class="button button-primary" type="button" @click="showCreateForm = !showCreateForm; selectedId = null">
          <span aria-hidden="true">＋</span> Nouvelle livraison
        </button>
      </div>

      <p v-if="error" class="notice notice-error">{{ error }}</p>
      <p v-if="message" class="notice notice-success">{{ message }}</p>

      <section class="stats-grid" aria-label="Résumé des livraisons">
        <article class="stat-card">
          <span class="stat-icon stat-icon-dark">▤</span>
          <span class="stat-label">Total des colis</span>
          <strong>{{ counts.all }}</strong>
          <span class="stat-caption">Toutes les livraisons</span>
        </article>
        <article class="stat-card">
          <span class="stat-icon stat-icon-amber">◷</span>
          <span class="stat-label">À préparer</span>
          <strong>{{ counts.pending }}</strong>
          <span class="stat-caption">En attente de départ</span>
        </article>
        <article class="stat-card">
          <span class="stat-icon stat-icon-blue">➜</span>
          <span class="stat-label">En livraison</span>
          <strong>{{ counts.in_transit }}</strong>
          <span class="stat-caption">Sur la route</span>
        </article>
        <article class="stat-card">
          <span class="stat-icon stat-icon-green">✓</span>
          <span class="stat-label">Livrées</span>
          <strong>{{ counts.delivered }}</strong>
          <span class="stat-caption">Remise confirmée</span>
        </article>
      </section>

      <section class="content-grid">
        <div class="panel delivery-panel">
          <div class="panel-heading">
            <div>
              <h2>Vos livraisons</h2>
              <p class="muted">Suivez et mettez à jour chaque colis.</p>
            </div>
            <span class="count-pill">{{ filteredDeliveries.length }} colis</span>
          </div>
          <nav class="filter-tabs" aria-label="Filtrer les livraisons">
            <button v-for="filter in [
              { id: 'all', label: 'Toutes' },
              { id: 'pending', label: 'À préparer' },
              { id: 'in_transit', label: 'En livraison' },
              { id: 'delivered', label: 'Livrées' },
            ]" :key="filter.id" type="button" :class="{ selected: activeFilter === filter.id }" @click="activeFilter = filter.id">
              {{ filter.label }} <span>{{ counts[filter.id] }}</span>
            </button>
          </nav>
          <div v-if="filteredDeliveries.length" class="delivery-list">
            <button
              v-for="delivery in filteredDeliveries"
              :key="delivery.id"
              type="button"
              class="delivery-row"
              :class="{ 'row-selected': selectedId === delivery.id }"
              @click="selectedId = delivery.id; showCreateForm = false; error = ''; message = ''"
            >
              <span class="delivery-avatar">{{ delivery.clientName?.charAt(0)?.toUpperCase() || 'C' }}</span>
              <span class="delivery-main">
                <strong>{{ delivery.clientName }}</strong>
                <span>{{ delivery.address }}</span>
              </span>
              <span class="delivery-meta">
                <span class="status-badge" :class="`status-${delivery.status}`">{{ statusLabel(delivery.status) }}</span>
                <small>{{ formatDate(delivery.createdAt) }}</small>
              </span>
              <span class="row-arrow" aria-hidden="true">›</span>
            </button>
          </div>
          <div v-else class="empty-state">
            <span class="empty-icon">▤</span>
            <strong>Aucune livraison ici</strong>
            <p>Ajoutez un colis pour commencer à suivre votre activité.</p>
            <button class="text-button" type="button" @click="showCreateForm = true">Créer une livraison <span>→</span></button>
          </div>
        </div>

        <aside v-if="showCreateForm" class="panel side-panel">
          <div class="panel-heading">
            <div><h2>Nouveau colis</h2><p class="muted">Renseignez les informations du destinataire.</p></div>
            <button class="icon-button close-button" type="button" aria-label="Fermer" @click="showCreateForm = false">×</button>
          </div>
          <form class="form-stack" @submit.prevent="submitDelivery">
            <label class="field"><span>Nom du destinataire</span><input v-model="deliveryForm.clientName" required maxlength="100" placeholder="Nom complet"></label>
            <label class="field"><span>Téléphone</span><input v-model="deliveryForm.phone" type="tel" required maxlength="30" placeholder="+261 34 00 000 00"></label>
            <label class="field"><span>Adresse de livraison</span><textarea v-model="deliveryForm.address" required maxlength="300" rows="2" placeholder="Adresse complète"></textarea></label>
            <label class="field"><span>Montant à encaisser <small>(optionnel)</small></span><input v-model="deliveryForm.amount" type="number" min="0" step="1" placeholder="0 Ar"></label>
            <label class="field"><span>Instructions <small>(optionnel)</small></span><textarea v-model="deliveryForm.notes" maxlength="500" rows="2" placeholder="Repère, consigne…"></textarea></label>
            <button class="button button-primary button-wide" :disabled="submitting">{{ submitting ? 'Enregistrement…' : 'Créer la livraison' }} <span>→</span></button>
          </form>
        </aside>

        <aside v-else-if="selectedDelivery" class="panel side-panel detail-panel">
          <div class="panel-heading">
            <div><div class="eyebrow">FICHE LIVRAISON</div><h2>{{ selectedDelivery.clientName }}</h2></div>
            <button class="icon-button close-button" type="button" aria-label="Fermer" @click="selectedId = null">×</button>
          </div>
          <span class="status-badge detail-status" :class="`status-${selectedDelivery.status}`">{{ statusLabel(selectedDelivery.status) }}</span>
          <div class="detail-block">
            <span class="detail-label">Téléphone</span>
            <a :href="`tel:${selectedDelivery.phone}`" class="detail-value">{{ selectedDelivery.phone }}</a>
          </div>
          <div class="detail-block"><span class="detail-label">Adresse</span><span class="detail-value">{{ selectedDelivery.address }}</span></div>
          <div v-if="selectedDelivery.notes" class="detail-block"><span class="detail-label">Instructions</span><span class="detail-value">{{ selectedDelivery.notes }}</span></div>
          <div v-if="selectedDelivery.amount !== null && selectedDelivery.amount !== undefined" class="detail-block"><span class="detail-label">Montant à encaisser</span><strong class="detail-value">{{ formatAmount(selectedDelivery.amount) }}</strong></div>
          <div class="detail-block"><span class="detail-label">Créée le</span><span class="detail-value">{{ formatDate(selectedDelivery.createdAt) }}</span></div>

          <div v-if="selectedDelivery.proofUrl" class="proof-section">
            <span class="detail-label">Preuve de livraison</span>
            <a :href="selectedDelivery.proofUrl" target="_blank" rel="noopener noreferrer">
              <img :src="selectedDelivery.proofUrl" alt="Photo de confirmation de livraison">
            </a>
            <small v-if="selectedDelivery.deliveredAt">Confirmée le {{ formatDate(selectedDelivery.deliveredAt) }}</small>
          </div>

          <template v-if="selectedDelivery.status !== 'delivered'">
            <div v-if="selectedDelivery.status === 'in_transit'" class="proof-upload">
              <label class="detail-label" for="proof-photo">Photo de confirmation <span class="required">*</span></label>
              <label class="upload-zone" for="proof-photo">
                <img v-if="proofPreview" :src="proofPreview" alt="Aperçu de la photo choisie">
                <template v-else><span class="upload-icon">↑</span><strong>Ajouter une photo</strong><small>JPG ou PNG, 5 Mo maximum</small></template>
              </label>
              <input id="proof-photo" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" @change="chooseProof">
            </div>
            <div class="detail-actions">
              <button
                v-if="selectedDelivery.status === 'pending' || selectedDelivery.status === 'failed'"
                class="button button-secondary button-wide"
                type="button"
                :disabled="submitting"
                @click="changeStatus(selectedDelivery.status === 'failed' ? 'pending' : 'in_transit')"
              >{{ selectedDelivery.status === 'failed' ? 'Réactiver la livraison' : 'Marquer en livraison' }} <span>→</span></button>
              <button
                v-if="selectedDelivery.status === 'in_transit'"
                class="button button-primary button-wide"
                type="button"
                :disabled="submitting || !proofFile"
                @click="changeStatus('delivered')"
              >{{ submitting ? 'Envoi de la preuve…' : 'Confirmer la livraison' }} <span>✓</span></button>
              <button
                v-if="selectedDelivery.status === 'pending' || selectedDelivery.status === 'in_transit'"
                class="button button-secondary button-wide"
                type="button"
                :disabled="submitting"
                @click="changeStatus('failed')"
              >Signaler un échec</button>
            </div>
          </template>
          <div v-else class="delivered-note"><span>✓</span> Livraison confirmée avec preuve photo</div>
        </aside>
      </section>

      <footer class="footer"><span>livra<span class="brand-period">.</span></span><span>Des livraisons plus simples, chaque jour.</span></footer>
    </main>
  </div>
</template>
