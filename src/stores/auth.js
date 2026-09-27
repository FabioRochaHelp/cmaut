import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { chamar } from '@/api'
import { db, doc, definirUsuarioLocal, enviarFila, limparDadosLocais, onSnapshot } from '@/banco'

const CHAVE_SESSAO = 'cmaut:sessao'

export const useAuthStore = defineStore('auth', () => {
  const usuario = ref(null) // { uid, email }
  const dados = ref(null) // documento usuarios/{uid}: perfil (role), turmas, turmaId e alunoId
  const deveTrocarSenha = ref(false)
  let pararDados = null

  // Conta desativada pela coordenação fica sem perfil (a API também bloqueia)
  const perfil = computed(() => (dados.value && dados.value.ativo !== false ? dados.value.role || null : null))
  const nome = computed(() => dados.value?.nome || usuario.value?.email || '')
  const uid = computed(() => usuario.value?.uid || null)

  function pode(...perfis) {
    return perfis.includes(perfil.value)
  }

  // Resolve na primeira leitura do documento, para o roteador já saber o perfil
  function assinarDados(u) {
    pararDados?.()
    pararDados = null
    dados.value = null
    if (!u) return Promise.resolve()
    return new Promise((resolve) => {
      pararDados = onSnapshot(
        doc(db, 'usuarios', u.uid),
        (s) => {
          dados.value = s.exists() ? { id: s.id, ...s.data() } : null
          resolve()
        },
        () => {
          dados.value = null
          resolve()
        }
      )
    })
  }

  async function aplicarSessao(s) {
    usuario.value = s ? { uid: s.uid, email: s.email } : null
    deveTrocarSenha.value = Boolean(s?.deveTrocarSenha)
    try {
      if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s))
      else localStorage.removeItem(CHAVE_SESSAO)
    } catch {
      // sem armazenamento local
    }
    definirUsuarioLocal(s?.uid)
    await assinarDados(usuario.value)
    if (s) enviarFila()
  }

  async function iniciar() {
    let sessao = null
    try {
      sessao = await chamar('sessao')
    } catch (e) {
      // Sem conexão: abre com a última sessão conhecida e os dados em cache
      if (e.code === 'unavailable') {
        try {
          sessao = JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null')
        } catch {
          sessao = null
        }
      }
    }
    await aplicarSessao(sessao)
  }

  async function entrar(email, senha) {
    await aplicarSessao(await chamar('entrar', { email: email.trim(), senha }))
  }

  async function trocarSenha(atual, nova) {
    await chamar('trocarSenha', { atual, nova })
    deveTrocarSenha.value = false
    try {
      localStorage.setItem(CHAVE_SESSAO, JSON.stringify({ uid: uid.value, email: usuario.value?.email, deveTrocarSenha: false }))
    } catch {
      // sem armazenamento local
    }
  }

  // Sessão expirada no servidor: volta ao login sem chamar a API
  function encerrarLocal() {
    pararDados?.()
    usuario.value = null
    dados.value = null
    limparDadosLocais()
    window.location.href = `${import.meta.env.BASE_URL}login`
  }

  async function sair() {
    pararDados?.()
    try {
      await chamar('sair')
    } catch (e) {
      console.warn('Falha ao encerrar a sessão no servidor', e)
    }
    // Remove os dados locais: aparelhos podem ser compartilhados na beira da piscina
    limparDadosLocais()
    localStorage.removeItem('turmaId')
    window.location.href = `${import.meta.env.BASE_URL}login`
  }

  return { usuario, dados, perfil, nome, uid, deveTrocarSenha, pode, iniciar, entrar, trocarSenha, sair, encerrarLocal }
})
