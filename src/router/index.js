import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from '../lib/supabaseClient'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('../pages/Login.vue'),
      meta: { requiresUnauth: true }
    },
    {
      path: '/',
      name: 'dashboard',
      component: () => import('../pages/Dashboard.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/products',
      name: 'products',
      component: () => import('../pages/Products.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/restock',
      name: 'restock',
      component: () => import('../pages/Restock.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/sales',
      name: 'sales',
      component: () => import('../pages/Sales.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/history',
      name: 'history',
      component: () => import('../pages/History.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/calculator',
      name: 'calculator',
      component: () => import('../pages/Calculator.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/reports',
      name: 'reports',
      component: () => import('../pages/Reports.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/customers',
      name: 'customers',
      component: () => import('../pages/Customers.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/map',
      name: 'map',
      component: () => import('../pages/MapView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/orders',
      name: 'orders',
      component: () => import('../pages/Orders.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/setoran',
      name: 'setoran',
      component: () => import('../pages/Setoran.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/setoran/:id',
      name: 'setoran-detail',
      component: () => import('../pages/SetoranDetail.vue'),
      meta: { requiresAuth: true }
    },

    {
      path: '/catalog-settings',
      name: 'catalog-settings',
      component: () => import('../pages/CatalogSettings.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/katalog',
      name: 'katalog',
      component: () => import('../pages/CatalogPublic.vue'),
      meta: { public: true }
    }
  ]
})

// Navigation Guard
router.beforeEach(async (to, from, next) => {
  // Skip auth check for public routes
  if (to.meta.public) {
    next()
    return
  }

  const { data: { session } } = await supabase.auth.getSession()
  const isAuthenticated = !!session

  if (to.meta.requiresAuth && !isAuthenticated) {
    next('/login')
  } else if (to.meta.requiresUnauth && isAuthenticated) {
    next('/')
  } else {
    next()
  }
})

export default router
