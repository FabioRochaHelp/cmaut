<script setup>
import AlunoFicha from '@/components/AlunoFicha.vue'
defineProps({ id: { type: String, required: true } })
</script>

<template>
  <div class="pagina">
    <RouterLink to="/alunos" class="btn btn-sutil nao-imprimir" style="margin: -0.5rem 0 0.75rem -0.5rem">Voltar para alunos</RouterLink>
    <AlunoFicha :aluno-id="id" :key="id" />
  </div>
</template>
