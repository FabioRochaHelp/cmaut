<script setup>
import { useUiStore } from '@/stores/ui'
const ui = useUiStore()
</script>

<template>
  <div class="avisos" aria-live="polite">
    <div v-for="a in ui.avisos" :key="a.id" class="aviso-flutuante" :class="a.tipo" role="status">
      <span>{{ a.texto }}</span>
      <button type="button" aria-label="Fechar aviso" @click="ui.fechar(a.id)">×</button>
    </div>
  </div>
</template>

<style scoped>
.avisos {
  position: fixed; z-index: 1000; right: 1rem; bottom: 1rem;
  display: flex; flex-direction: column; gap: 0.5rem; max-width: min(420px, calc(100vw - 2rem));
}
.aviso-flutuante {
  display: flex; gap: 0.75rem; align-items: flex-start;
  background: var(--abismo); color: #fff; padding: 0.75rem 0.9rem;
  border-radius: var(--raio-p); box-shadow: var(--sombra-modal);
  border-left: 4px solid #6fcf97; font-size: 0.93rem;
}
.aviso-flutuante.erro { border-left-color: #ff6b7f; }
.aviso-flutuante.aviso { border-left-color: #f2c14e; }
.aviso-flutuante span { flex: 1; }
.aviso-flutuante button {
  background: none; border: 0; color: #fff; font-size: 1.25rem; line-height: 1; cursor: pointer; opacity: 0.7;
}
@media (max-width: 900px) { .avisos { bottom: 5rem; right: 0.75rem; } }
</style>
