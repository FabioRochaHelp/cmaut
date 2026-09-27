<script setup>
import { useAuthStore } from '@/stores/auth'
import AlunoFicha from '@/components/AlunoFicha.vue'
const auth = useAuthStore()
</script>

<template>
  <div class="pagina">
    <AlunoFicha v-if="auth.dados?.alunoId" :aluno-id="auth.dados?.alunoId" somente-leitura />
  </div>
</template>
