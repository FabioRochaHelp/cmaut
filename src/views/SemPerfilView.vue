<script setup>
import { useAuthStore } from '@/stores/auth'
const auth = useAuthStore()
</script>

<template>
  <div class="pagina" style="max-width: 560px; margin: 4rem auto">
    <div class="painel">
      <h1>Acesso sem perfil</h1>
      <p style="margin-top: 0.75rem">
        A conta <strong>{{ auth.usuario?.email }}</strong> existe, mas ainda não tem um perfil no sistema do curso.
        Peça à coordenação para concluir seu cadastro.
      </p>
      <button class="btn" @click="auth.sair()">Sair</button>
    </div>
  </div>
</template>
