<script setup>
import { computed } from 'vue'
import { situacaoAptidao } from '@/utils/aptidao'
const props = defineProps({ aptidao: { type: Object, default: null }, curto: Boolean })
const s = computed(() => situacaoAptidao(props.aptidao))
const classe = computed(() => ({ apto: 'ok', vencendo: 'atencao' })[s.value.codigo] || 'bloqueio')
</script>

<template>
  <span class="selo" :class="classe" :title="s.texto">{{ curto ? s.curto : s.texto }}</span>
</template>
