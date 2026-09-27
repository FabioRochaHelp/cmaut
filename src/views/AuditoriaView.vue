<script setup>
import { computed, ref } from 'vue'
import { collection, db, limit, orderBy, query, where } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useColecao } from '@/composables/firestore'
import { fmtTs } from '@/utils/datas'

const turma = useTurmaStore()
const { itens, carregando, erro } = useColecao(() =>
  turma.turmaId
    ? query(collection(db, 'auditoria'), where('turmaId', '==', turma.turmaId), orderBy('em', 'desc'), limit(200))
    : null
)

const COLECOES = {
  alunos: 'Alunos',
  mergulhos: 'Mergulhos',
  avaliacoes: 'Avaliações',
  frequencias: 'Chamada',
  atividades: 'Atividades',
  aptidaoStatus: 'Aptidão',
  fases: 'Fases',
  ocorrencias: 'Ocorrências'
}
const ACOES = { criacao: 'Criou', alteracao: 'Alterou', exclusao: 'Excluiu' }

const filtro = ref('')
const aberto = ref(null)
const lista = computed(() => itens.value.filter((i) => !filtro.value || i.colecao === filtro.value))

function valor(v) {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}
function descricao(i) {
  const d = i.alteracoes || {}
  const nome = d.alunoNome?.para || d.alunoNome?.de || d.nome?.para || d.nome?.de || d.titulo?.para || ''
  return nome
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Auditoria</h1>
        <p>Registro automático de quem criou, alterou ou excluiu dados desta turma (últimos 200 eventos).</p>
      </div>
    </div>

    <div class="filtros">
      <select v-model="filtro" aria-label="Tipo de registro">
        <option value="">Todos os registros</option>
        <option v-for="(r, k) in COLECOES" :key="k" :value="k">{{ r }}</option>
      </select>
    </div>

    <div v-if="erro" class="aviso bloqueio">
      Não foi possível carregar a auditoria. Tente novamente em instantes.
    </div>

    <section class="painel sem-padding">
      <p v-if="!carregando && !lista.length" class="vazio">Nenhum evento registrado.</p>
      <div v-else class="rolagem">
        <table class="tabela">
          <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Registro</th><th>Campos</th></tr></thead>
          <tbody>
            <template v-for="i in lista" :key="i.id">
              <tr class="clicavel" @click="aberto = aberto === i.id ? null : i.id">
                <td class="num">{{ fmtTs(i.em, true) }}</td>
                <td>{{ i.autorNome || 'Sistema' }}</td>
                <td>
                  <span class="selo" :class="{ exclusao: 'bloqueio', criacao: 'ok', alteracao: 'info' }[i.acao]">{{ ACOES[i.acao] }}</span>
                </td>
                <td>{{ COLECOES[i.colecao] || i.colecao }}<div class="sutil">{{ descricao(i) }}</div></td>
                <td class="sutil">{{ Object.keys(i.alteracoes || {}).join(', ') }}</td>
              </tr>
              <tr v-if="aberto === i.id">
                <td colspan="5" class="detalhe">
                  <table class="tabela">
                    <thead><tr><th>Campo</th><th>Antes</th><th>Depois</th></tr></thead>
                    <tbody>
                      <tr v-for="(v, campo) in i.alteracoes" :key="campo">
                        <td><strong>{{ campo }}</strong></td>
                        <td class="valor">{{ valor(v.de) }}</td>
                        <td class="valor">{{ valor(v.para) }}</td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.detalhe { background: var(--nevoa); padding: 0.75rem; }
.detalhe .tabela { background: var(--superficie); }
.valor { max-width: 380px; word-break: break-word; font-size: 0.85rem; }
</style>
