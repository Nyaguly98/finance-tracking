<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const router = useRouter()
const route = useRoute()
const verification = ref(new URLSearchParams(route.hash.slice(1)).get('verify') || '')
const resetToken = ref(new URLSearchParams(route.hash.slice(1)).get('reset') || '')
if (verification.value || resetToken.value) void router.replace({ path: route.path, query: route.query, hash: '' })
const name = ref('')
const email = ref('')
const remember = ref(false)
const message = ref(route.query.reason === 'session' ? 'Deine Sitzung ist gesperrt oder abgelaufen. Bitte melde dich erneut an.' : '')
const busy = ref(false)
type Mode = 'login' | 'register' | 'forgot-password' | 'reset-password'
const mode = ref<Mode>(resetToken.value ? 'reset-password' : 'login')
const forgot = computed(() => mode.value === 'forgot-password')
const resetting = computed(() => mode.value === 'reset-password')
const recovery = computed(() => forgot.value || resetting.value)
const newPassword = computed(() => registering.value || resetting.value)
const showPassword = ref(false)
const registering = computed(() => mode.value === 'register')
const password = ref('')
const confirmation = ref('')
const confirmationInput = ref<HTMLInputElement | null>(null)

watchEffect(() => {
  const mismatch = confirmation.value !== '' && confirmation.value !== password.value
  confirmationInput.value?.setCustomValidity(mismatch ? 'Die Passwörter stimmen nicht überein.' : '')
})

function switchMode(nextMode: Mode) {
  if (nextMode !== mode.value) {
    password.value = ''
    confirmation.value = ''
    resetToken.value = ''
  }
  message.value = ''
  mode.value = nextMode
  showPassword.value = false
}

function unexpectedResponse(status: number) {
  if (status === 403) return 'Die Anfrage wurde vom Server abgelehnt. Bitte öffne die Seite über die übliche Adresse und versuche es erneut.'
  if (status === 429) return 'Zu viele Versuche. Bitte versuche es später erneut.'
  if (status >= 500) return 'Der Server ist gerade nicht erreichbar. Bitte versuche es erneut.'
  return 'Unerwartete Antwort vom Server. Bitte versuche es erneut.'
}

async function submit() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    const action = verification.value ? 'verify' : mode.value
    const body = action === 'verify' ? { token: verification.value }
      : action === 'forgot-password' ? { email: email.value }
      : action === 'reset-password' ? { token: resetToken.value, password: password.value }
      : { name: name.value, email: email.value, password: password.value, remember: remember.value }
    const response = await fetch('/api/auth/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (response.status === 204 && action === 'login') {
      await router.push('/')
      return
    }
    const result: { message?: string } | null = await response.json().catch(() => null)
    if (action === 'verify' && [200, 400, 409].includes(response.status)) verification.value = ''
    if (action === 'reset-password' && response.status === 410) switchMode('forgot-password')
    if (response.ok) {
      switchMode('login')
      password.value = ''
      confirmation.value = ''
    }
    message.value = result?.message ?? unexpectedResponse(response.status)
  } catch {
    message.value = 'Der Server ist gerade nicht erreichbar. Bitte versuche es erneut.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <section class="auth-card app-card">
      <aside class="art-panel">
        <img src="/4af1e9e1-7bb4-4a6b-a50f-1e2a303d7984.jpg" alt="Finanzgrafik im Weltraum" />
        <div class="shade"></div>
        <div class="brand"><b class="brand-mark" aria-hidden="true">H</b><span>Haushaltsbuch</span></div>
        <div class="art-copy">
          <small>DEINE FINANZEN. DEIN ÜBERBLICK.</small>
          <h1>Bring deine Finanzen auf Kurs.</h1>
          <p>Plane Ausgaben, behalte Budgets im Blick und erreiche deine Sparziele.</p>
        </div>
      </aside>

      <div class="form-panel">
        <div class="mobile-brand"><b class="brand-mark" aria-hidden="true">H</b><span>Haushaltsbuch</span></div>
        <div class="form-content" :class="{ 'login-mode': !registering }">
          <template v-if="verification"><h2>E-Mail-Adresse bestätigen</h2><p>Aktiviere dein Haushaltsbuch-Konto.</p><button class="submit bg-primary-gradient" type="button" :disabled="busy" @click="submit">Adresse bestätigen</button></template>
          <template v-else><div v-if="!recovery" class="switch" aria-label="Formular auswählen">
            <button :class="{ active: !registering }" type="button" :disabled="busy" @click="switchMode('login')">Anmelden</button>
            <button :class="{ active: registering }" type="button" :disabled="busy" @click="switchMode('register')">Registrieren</button>
          </div>

          <header v-if="recovery">
            <h2>{{ forgot ? 'Passwort vergessen?' : 'Neues Passwort festlegen' }}</h2>
            <p>{{ forgot ? 'Gib die E-Mail-Adresse deines Kontos ein. Wir senden dir einen Rücksetzlink.' : 'Wähle dein neues Passwort und gib es zur Bestätigung erneut ein.' }}</p>
          </header>
          <header v-else>
            <small>{{ registering ? 'STARTE NOCH HEUTE' : 'WILLKOMMEN ZURÜCK' }}</small>
            <h2>{{ registering ? 'Konto erstellen' : 'Schön, dich zu sehen' }}</h2>
            <p>{{ registering ? 'Erstelle dein Konto und übernimm die Kontrolle über deine Finanzen.' : 'Melde dich an, um deinen Finanzüberblick zu öffnen.' }}</p>
          </header>

          <form @submit.prevent="submit">
            <label v-if="registering">
              <span>Name</span>
              <span class="input-box field-surface">
                <svg viewBox="0 0 24 24"><path d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" /></svg>
                <input v-model="name" maxlength="120" type="text" placeholder="Max Mustermann" autocomplete="name" required />
              </span>
            </label>
            <label v-if="!resetting">
              <span>E-Mail-Adresse</span>
              <span class="input-box field-surface">
                <svg viewBox="0 0 24 24"><path d="m3 6 9 7 9-7M5 19h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2Z" /></svg>
                <input v-model="email" maxlength="254" type="email" placeholder="name@beispiel.de" autocomplete="email" required />
              </span>
            </label>
            <label v-if="!forgot">
              <span>{{ resetting ? 'Neues Passwort' : 'Passwort' }}</span>
              <span class="input-box field-surface">
                <svg viewBox="0 0 24 24"><path d="M6 10V8a6 6 0 0 1 12 0v2M5 10h14v11H5V10Z" /></svg>
                <input v-model="password" :type="showPassword ? 'text' : 'password'" :placeholder="newPassword ? 'Mindestens 15 Zeichen' : 'Dein Passwort'" :minlength="newPassword ? 15 : undefined" maxlength="512" :autocomplete="newPassword ? 'new-password' : 'current-password'" required />
                <button class="show" type="button" @click="showPassword = !showPassword">{{ showPassword ? 'Verbergen' : 'Anzeigen' }}</button>
              </span>
            </label>

            <label v-if="newPassword">
              <span>Passwort wiederholen</span>
              <span class="input-box field-surface">
                <input ref="confirmationInput" v-model="confirmation" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" required />
              </span>
            </label>

            <div v-if="mode === 'login'" class="options">
              <label class="check"><input v-model="remember" type="checkbox" /> Angemeldet bleiben</label>
              <button class="link" type="button" :disabled="busy" @click="switchMode('forgot-password')">Passwort vergessen?</button>
            </div>
            <label v-if="registering" class="check terms"><input type="checkbox" required /> <span>Ich akzeptiere die <!-- TODO: Auf die echten Nutzungsbedingungen und die Datenschutzerklärung verlinken, sobald es sie gibt. --><a href="#">Nutzungsbedingungen</a> und den Datenschutz.</span></label>

            <button class="submit bg-primary-gradient flex items-center justify-center gap-2" type="submit" :disabled="busy">
              {{ forgot ? 'Rücksetzlink anfordern' : resetting ? 'Passwort speichern' : registering ? 'Kostenlos registrieren' : 'Anmelden' }}
              <span v-if="registering">→</span>
            </button>
          </form>

          <p v-if="recovery" class="hint"><button type="button" :disabled="busy" @click="switchMode('login')">Zurück zur Anmeldung</button></p>
          <p v-else class="hint">
            {{ registering ? 'Du hast bereits ein Konto?' : 'Noch nicht dabei?' }}
            <button type="button" :disabled="busy" @click="switchMode(registering ? 'login' : 'register')">{{ registering ? 'Jetzt anmelden' : 'Konto erstellen' }}</button>
          </p>
        </template>
        <p v-if="message" role="status">{{ message }}</p>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.auth-page { box-sizing:border-box; width:100%; height:100vh; height:100dvh; display:grid; place-items:center; padding:clamp(.75rem,3vh,2rem); overflow:hidden; }
.auth-card { z-index:1; display:grid; grid-template-columns:1.05fr minmax(390px,.95fr); width:min(1080px,100%); height:min(680px,100%); min-height:0; overflow:hidden; background:color-mix(in srgb, var(--card) 91%, transparent); box-shadow:0 35px 100px #0009; }
.art-panel { position:relative; min-height:0; overflow:hidden; }
.art-panel>img { width:100%; height:100%; object-fit:cover; object-position:center; }
.shade { position:absolute; inset:0; background:linear-gradient(#10052b22 25%,#0b031cf0); }
.brand,.mobile-brand { display:flex; align-items:center; gap:.7rem; font-weight:700; }
.brand { position:absolute; top:2rem; left:2rem; }
.art-copy { position:absolute; right:2.6rem; bottom:2.8rem; left:2.6rem; }
small { color:#c36fff; font-size:.7rem; font-weight:800; letter-spacing:.15em; }
.art-copy h1 { max-width:450px; margin:.7rem 0 1.2rem; font-size:clamp(2.4rem,4vw,3.8rem); line-height:.98; letter-spacing:-.055em; }
.art-copy p { max-width:420px; margin:0; color:#c9c0dc; line-height:1.6; }
.form-panel { display:flex; min-height:0; padding:clamp(1rem,3vh,2.5rem) clamp(1.5rem,5vw,4.5rem); overflow:hidden; background:var(--surface-gradient); }
.mobile-brand { display:none; }
.form-content { width:100%; max-width:410px; margin:auto; }
.switch { display:grid; grid-template-columns:1fr 1fr; gap:.35rem; margin-bottom:3rem; padding:.35rem; border:1px solid #ffffff17; border-radius:13px; background:#08021866; }
.form-content.login-mode .switch { margin-bottom:2rem; }
.switch button { padding:.72rem; border:0; border-radius:9px; color:#a99fc0; background:none; font-weight:700; cursor:pointer; }
.switch button.active { color:#fff; background:linear-gradient(100deg,#9b42efcc,#306bdccc); box-shadow:0 8px 22px #4e259966; }
header h2 { margin:.55rem 0 0; font-size:clamp(2rem,4vw,2.75rem); letter-spacing:-.045em; }
header p { margin:.8rem 0 0; color:var(--muted-foreground); font-size:.9rem; line-height:1.55; }
form { display:grid; gap:1.1rem; margin-top:2rem; }
form>label { display:grid; gap:.5rem; color:#ddd7e9; font-size:.76rem; font-weight:700; }
.input-box { display:flex; align-items:center; min-height:3.25rem; padding:0 .95rem; }
.input-box svg { width:1.05rem; flex:none; fill:none; stroke:#8e83a7; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
.input-box input { min-width:0; flex:1; padding:.9rem .75rem; border:0; outline:0; color:inherit; background:transparent; font-size:.85rem; }
.input-box input::placeholder { color:#71677f; }
.show,.link,.hint button { padding:0; border:0; color:var(--accent-foreground); background:none; font-size:.7rem; cursor:pointer; }
.options { display:flex; align-items:center; justify-content:space-between; }
.check { display:flex!important; grid-template-columns:auto 1fr; align-items:center; gap:.55rem; color:#a79db9!important; font-size:.73rem!important; font-weight:400!important; line-height:1.45; }
.check input { width:.95rem; height:.95rem; accent-color:var(--primary); }
.terms a { color:var(--accent-foreground); }
.submit { min-height:3.35rem; margin-top:.2rem; border:0; border-radius:var(--control-radius); color:var(--primary-foreground); box-shadow:var(--primary-shadow); font-weight:800; cursor:pointer; transition:.2s; }
.submit:hover { transform:translateY(-2px); box-shadow:var(--primary-hover-shadow); }
.submit span { font-size:1.15rem; }
.hint { margin:1.6rem 0 0; color:#9186a8; font-size:.77rem; text-align:center; }
.hint button { margin-left:.3rem; font-weight:800; }
@media(max-width:850px){.auth-page{padding:clamp(0px,2vh,1rem)}.auth-card{height:100%;grid-template-columns:1fr}.art-panel{display:none}.form-panel{height:100%;padding:clamp(1rem,3vh,2rem) clamp(1.25rem,7vw,3rem)}.mobile-brand{display:flex;position:absolute}.form-content{padding-top:clamp(3.5rem,9vh,4.5rem)}.switch{margin-bottom:clamp(1.2rem,4vh,2.3rem)}}
@media(max-width:480px){.auth-page{padding:0}.auth-card{height:100%;border:0;border-radius:0}.form-panel{height:100%}.options{gap:1rem}}
@media(max-height:1000px){.switch{margin-bottom:1.25rem}header h2{font-size:1.8rem}header p{margin-top:.45rem}.form-content{max-width:390px}form{gap:.72rem;margin-top:1rem}.input-box{min-height:2.75rem}.input-box input{padding:.67rem .7rem}.submit{min-height:2.85rem}.hint{margin-top:.8rem}.art-copy{bottom:1.6rem}.art-copy h1{font-size:2.7rem;margin-bottom:.75rem}}
@media(max-height:620px){.mobile-brand{display:none}.form-content{padding-top:0}.switch{margin-bottom:.7rem;padding:.25rem}.switch button{padding:.48rem}header small{display:none}header h2{font-size:1.45rem}header p{margin-top:.25rem;font-size:.78rem}form{gap:.45rem;margin-top:.65rem}form>label{gap:.25rem}.input-box{min-height:2.35rem}.input-box input{padding:.48rem .65rem}.submit{min-height:2.45rem}.hint{margin-top:.45rem}.art-copy p{display:none}.art-copy h1{font-size:2.15rem}}
@media (min-width: 851px) {
  .auth-card:has(.terms) { height: min(820px, 100%); }
}
.form-panel { overflow-y: auto; }
</style>
