<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
const router = useRouter()
const error = ref('')
async function logout() {
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    if (!response.ok) throw new Error()
    await router.replace('/login')
  } catch {
    error.value = 'Abmelden fehlgeschlagen. Bitte versuche es erneut.'
  }
}
</script>
<template>
  <div>Hier baue ich eine Navigationsleiste um durch die einzelenen Seiten zu navigieren</div>
<button type="button" @click="logout">Abmelden</button><p v-if="error" role="alert">{{ error }}</p>
</template>
