<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import Icone from './Icone.vue'

const props = defineProps({
  aberto: Boolean,
  titulo: { type: String, default: '' },
  largura: { type: String, default: '640px' }
})
const emit = defineEmits(['fechar'])
const dialogo = ref(null)

watch(
  () => props.aberto,
  (v) => {
    const d = dialogo.value
    if (!d) return
    if (v && !d.open) d.showModal()
    if (!v && d.open) d.close()
  },
  { flush: 'post' }
)
onMounted(() => props.aberto && dialogo.value?.showModal())
onBeforeUnmount(() => dialogo.value?.open && dialogo.value.close())

function aoCancelar(e) {
  e.preventDefault()
  emit('fechar')
}
</script>

<template>
  <dialog ref="dialogo" class="janela" :style="{ '--largura': largura }" @cancel="aoCancelar">
    <template v-if="aberto">
      <header class="janela-topo">
        <h2>{{ titulo }}</h2>
        <button type="button" class="btn btn-sutil" aria-label="Fechar" @click="emit('fechar')">
          <Icone nome="fechar" />
        </button>
      </header>
      <div class="janela-corpo">
        <slot />
      </div>
      <footer v-if="$slots.rodape" class="janela-rodape">
        <slot name="rodape" />
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
.janela {
  width: min(var(--largura), calc(100vw - 1.5rem));
  max-height: calc(100dvh - 2rem);
  padding: 0;
  border: 0;
  border-radius: var(--raio);
  box-shadow: var(--sombra-modal);
  color: var(--texto);
  display: none;
}
.janela[open] { display: flex; flex-direction: column; }
.janela::backdrop { background: rgba(14, 42, 56, 0.55); }
.janela-topo {
  display: flex; align-items: center; justify-content: space-between; gap: 1rem;
  padding: 1rem 1.25rem; border-bottom: 1px solid var(--linha);
  border-top: 4px solid var(--abismo);
}
.janela-corpo { padding: 1.25rem; overflow-y: auto; }
.janela-rodape {
  display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem;
  padding: 0.9rem 1.25rem; border-top: 1px solid var(--linha); background: #f8fafb;
}
@media (max-width: 640px) {
  .janela { width: 100vw; max-width: 100vw; max-height: 100dvh; height: 100dvh; border-radius: 0; margin: 0; }
}
</style>
