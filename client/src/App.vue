<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import NavbarVue from './Navbar-Vue.vue'

const router = useRouter()
const route = useRoute()
const showNavbar = computed(() => !route.meta.hideNavbar)

// Read-only checks also pick up activity from other tabs without extending the session.
watch(() => route.name === 'dashboard', (open, _, cleanup) => {
  if (!open) return
  const controller = new AbortController()
  const options = { signal: controller.signal, passive: true }
  let checkTimer: number
  let activityTimer: number | undefined
  let lastSent = 0
  let sequence = 0

  async function check(activity = false) {
    const current = ++sequence
    try {
      const response = await fetch(activity ? '/api/auth/activity' : '/api/auth/session', {
        method: activity ? 'POST' : 'GET',
        ...(activity && { headers: { 'Content-Type': 'application/json' }, body: '{}' }),
        signal: controller.signal,
      })
      if (controller.signal.aborted || current !== sequence) return
      if (response.status !== 204) {
        await router.replace({ name: 'auth', query: { reason: 'session' } })
        return
      }
      const remaining = Number(response.headers.get('X-Session-Remaining-Ms') ?? 30 * 60 * 1000)
      window.clearTimeout(checkTimer)
      checkTimer = window.setTimeout(() => void check(), Math.max(100, remaining))
    } catch {
      if (!controller.signal.aborted && current === sequence) void router.replace({ name: 'auth' })
    }
  }

  function onActivity(event: Event) {
    if (!event.isTrusted || document.hidden || activityTimer !== undefined) return
    activityTimer = window.setTimeout(() => {
      activityTimer = undefined
      lastSent = Date.now()
      void check(true)
    }, Math.max(0, 10000 - (Date.now() - lastSent)))
  }
  function onVisible() {
    if (!document.hidden) void check()
  }
  for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove']) {
    window.addEventListener(event, onActivity, options)
  }
  document.addEventListener('visibilitychange', onVisible, options)
  void check()
  cleanup(() => {
    controller.abort()
    window.clearTimeout(checkTimer)
    window.clearTimeout(activityTimer)
  })
}, { immediate: true })
</script>

<template>
  <div class="app-shell">
    <template v-if="showNavbar">
      <NavbarVue />
      <main class="page-container py-8 sm:py-12">
        <RouterView />
      </main>
    </template>
    <RouterView v-else />
  </div>
</template>
