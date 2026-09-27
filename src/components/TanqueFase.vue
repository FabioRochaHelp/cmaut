<script setup>
// Indicador de fase: um "tanque" cujo nível de água representa o progresso.
// A cor da água acompanha a profundidade da fase no curso.
import { computed } from 'vue'
import Icone from './Icone.vue'
import { corEscura } from '@/utils/fases'

const props = defineProps({
  resumo: { type: Object, default: null },
  cor: { type: String, default: '#2A86A8' },
  grande: Boolean
})

const status = computed(() => props.resumo?.status || 'bloqueada')
const pct = computed(() => Math.round((props.resumo?.progresso || 0) * 100))
const nivel = computed(() => (status.value === 'concluida' ? 100 : status.value === 'bloqueada' ? 0 : Math.max(pct.value, 4)))
const textoNaAgua = computed(() => nivel.value > 55 && corEscura(props.cor))

const rotulo = computed(() => {
  if (!props.resumo) return 'Sem dados'
  if (status.value === 'concluida') return props.resumo.liberadaPorExcecao ? 'Liberada' : 'Concluída'
  if (status.value === 'bloqueada') return 'Bloqueada'
  if (props.resumo.semCriterios) return 'Aguardando'
  return `${pct.value}%`
})

const dica = computed(() => {
  const r = props.resumo
  if (!r) return 'Progressão ainda não calculada'
  const partes = [rotulo.value]
  if (r.mergulhosMinimos) partes.push(`${r.mergulhos}/${r.mergulhosMinimos} mergulhos`)
  if (r.minutosFundoMinimos) partes.push(`${r.minutosFundo}/${r.minutosFundoMinimos} min de fundo`)
  if (r.habilidadesExigidas) partes.push(`${r.habilidadesConcluidas}/${r.habilidadesExigidas} habilidades`)
  if (r.mediaTeorica !== null && r.mediaTeorica !== undefined) partes.push(`média teórica ${r.mediaTeorica}`)
  return partes.join('\n')
})
</script>

<template>
  <div class="tanque" :class="[status, { grande }]" :title="dica" role="img" :aria-label="dica">
    <div class="agua" :style="{ height: nivel + '%', background: cor }"></div>
    <span class="rotulo" :class="{ claro: textoNaAgua }">
      <Icone v-if="status === 'concluida'" nome="check" :tamanho="grande ? 18 : 14" />
      <Icone v-else-if="status === 'bloqueada'" nome="cadeado" :tamanho="grande ? 18 : 14" />
      {{ rotulo }}
    </span>
  </div>
</template>

<style scoped>
.tanque {
  position: relative;
  height: 2.25rem;
  min-width: 6.5rem;
  border: 1px solid var(--linha-forte);
  border-radius: var(--raio-p);
  background: var(--superficie);
  overflow: hidden;
}
.tanque.grande { height: 3.25rem; }
.tanque.bloqueada {
  background: repeating-linear-gradient(-45deg, #f4f7f8 0 6px, #e8eef1 6px 12px);
  border-style: dashed;
}
.agua {
  position: absolute; left: 0; right: 0; bottom: 0;
  transition: height 0.6s ease;
}
.tanque.em_andamento .agua { opacity: 0.85; }
.rotulo {
  position: relative;
  display: flex; align-items: center; justify-content: center; gap: 0.3rem;
  height: 100%;
  font-size: 0.82rem; font-weight: 600;
  color: var(--texto);
  font-variant-numeric: tabular-nums;
}
.tanque.grande .rotulo { font-size: 0.95rem; }
.rotulo.claro { color: #fff; }
.tanque.bloqueada .rotulo { color: var(--texto-3); font-weight: 500; }
</style>
