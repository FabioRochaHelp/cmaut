<script setup>
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { traduzirErro } from '@/utils/erros'
import { paginaInicial } from '@/router'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const email = ref('')
const senha = ref('')
const erro = ref('')
const info = ref('')
const enviando = ref(false)

async function entrar() {
  erro.value = ''
  info.value = ''
  enviando.value = true
  try {
    await auth.entrar(email.value, senha.value)
    router.replace(route.query.voltar || paginaInicial(auth.perfil))
  } catch (e) {
    erro.value = traduzirErro(e)
  } finally {
    enviando.value = false
  }
}

// Sem envio de e-mail: a coordenação define uma senha provisória em Usuários e equipe
function esqueci() {
  erro.value = ''
  info.value = 'Peça à coordenação do curso uma senha provisória. Ela é definida em Usuários e equipe.'
}

const faixas = ['Fundamentação teórica', 'Ambiente controlado', 'Ambiente aberto', 'Procura – cadáver e objetos', 'Conclusão']
</script>

<template>
  <div class="login">
    <section class="profundidade" aria-hidden="true">
      <div class="titulo">
        <img class="insignia" src="/logo.png" alt="Insígnia de mergulhador do Corpo de Bombeiros" width="300" height="135" />
        <h1>Curso de Mergulho Autônomo</h1>
        <p>14º Grupamento de Bombeiros, Presidente Prudente</p>
      </div>
      <ol class="faixas">
        <li v-for="(f, i) in faixas" :key="f" :style="{ '--i': i }">{{ f }}</li>
      </ol>
    </section>

    <section class="formulario">
      <form @submit.prevent="entrar">
        <h2>Entrar</h2>
        <p class="sutil">Use o e-mail cadastrado pela coordenação do curso.</p>

        <div v-if="erro" class="aviso bloqueio" role="alert">{{ erro }}</div>
        <div v-if="info" class="aviso">{{ info }}</div>

        <label class="campo">
          <span>E-mail</span>
          <input v-model="email" type="email" autocomplete="username" required />
        </label>
        <label class="campo">
          <span>Senha</span>
          <input v-model="senha" type="password" autocomplete="current-password" required />
        </label>

        <button class="btn btn-primario entrar" :disabled="enviando">
          {{ enviando ? 'Entrando…' : 'Entrar' }}
        </button>
        <button type="button" class="btn btn-sutil" @click="esqueci">Esqueci minha senha</button>
      </form>
    </section>
  </div>
</template>

<style scoped>
.login { min-height: 100vh; display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
.profundidade { display: flex; flex-direction: column; background: var(--abismo); color: #fff; border-top: 6px solid var(--vermelho); }
.titulo { padding: clamp(2rem, 6vw, 4.5rem) clamp(1.5rem, 5vw, 4rem) 2.5rem; }
.insignia { width: min(300px, 70%); height: auto; display: block; }
.titulo h1 { font-size: clamp(2.2rem, 4.5vw, 3.6rem); font-weight: 600; margin-top: 1.25rem; max-width: 14ch; line-height: 1.02; }
.titulo p { color: #9fb7c2; margin-top: 0.75rem; }
.faixas { list-style: none; margin: auto 0 0; padding: 0; }
.faixas li {
  padding: 0.95rem clamp(1.5rem, 5vw, 4rem);
  font-family: var(--fonte-titulo); font-size: 1.05rem; font-weight: 500;
  background: color-mix(in srgb, #9fd3e3, #06263a calc(var(--i) * 22%));
  color: #06263a;
}
.faixas li:nth-child(n + 3) { color: #e6f3f8; }
.formulario { display: flex; align-items: center; justify-content: center; padding: 2rem 1.25rem; }
form { width: min(380px, 100%); display: flex; flex-direction: column; gap: 1rem; }
form h2 { font-size: 1.9rem; }
form .sutil { margin: -0.5rem 0 0.25rem; }
.entrar { min-height: 2.9rem; font-size: 1rem; margin-top: 0.25rem; }
@media (max-width: 820px) {
  .login { grid-template-columns: 1fr; }
  .faixas li { padding-block: 0.5rem; font-size: 0.95rem; }
  .titulo { padding-bottom: 1.5rem; }
}
</style>
