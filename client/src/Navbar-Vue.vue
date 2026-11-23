<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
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
  <header class="border-b bg-card">
    <nav class="page-container flex flex-wrap items-center justify-between gap-3 py-4" aria-label="Hauptnavigation">
      <RouterLink :to="{ name: 'dashboard' }" class="flex items-center gap-3 font-bold">
        <span class="brand-mark" aria-hidden="true">H</span>
        Haushaltsbuch
      </RouterLink>
      <Button type="button" variant="outline" @click="logout">Abmelden</Button>
    </nav>
    <p v-if="error" role="alert" class="page-container pb-4 text-sm text-error-foreground">
      {{ error }}
    </p>
  </header>
</template>
