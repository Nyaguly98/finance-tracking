import DashboardVue from '@/Dashboard-Vue.vue'
import LoginRegister from '@/Login-Register.vue'
import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardVue },
    { path: '/test', redirect: '/' },
    {
      path: '/login-register',
      alias: '/login',
      name: 'auth',
      component: LoginRegister,
      meta: { hideNavbar: true },
    },
  ],
})

async function hasSession() {
  try {
    return (await fetch('/api/auth/session')).status === 204
  } catch {
    // A session must be confirmed before opening the dashboard.
    return false
  }
}

router.beforeEach(async (to, from) => {
  if (to.name === 'dashboard') return (await hasSession()) || { name: 'auth' }
  if (to.name !== 'auth') return
  // Links from account emails and in-page navigation stay on the auth page.
  if (from.name === 'auth' || /(?:^#|&)(?:verify|reset)=/.test(to.hash)) return
  if (await hasSession()) return { name: 'dashboard' }
})

export default router
