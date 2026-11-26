// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@pinia/nuxt'],
  devtools: { enabled: true },
  app: { head: { htmlAttrs: { lang: 'ru' } } },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    databaseUrl: '',
  },
  compatibilityDate: '2025-07-15',
  typescript: {
    typeCheck: true,
  },
})
