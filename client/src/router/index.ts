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

router.beforeEach(async (to) => {
  if (to.name !== 'dashboard') return
  try {
    if ((await fetch('/api/auth/session')).status === 204) return
  } catch {
    // A session must be confirmed before opening the dashboard.
  }
  return { name: 'auth' }
})

export default router
