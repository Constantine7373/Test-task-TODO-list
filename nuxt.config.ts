// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@pinia/nuxt'],
  devtools: { enabled: true },
  runtimeConfig: {
    databaseUrl: '',
  },
  compatibilityDate: '2025-07-15',
  typescript: {
    typeCheck: true,
  },
})
