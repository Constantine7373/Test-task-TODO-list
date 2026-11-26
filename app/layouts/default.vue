<template>
  <main class="wrapper">
    <slot />
  </main>
</template>

<style scoped>
.wrapper {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: clamp(1rem, 4vw, 2.5rem);
}
</style>
