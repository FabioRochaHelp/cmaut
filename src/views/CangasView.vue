<script setup>
// Cangas (duplas fixas de alunos) e missões da turma. Gravadas no documento
// da turma: cangas = [{ numero, alunos: [id, id] }], missoes = { missão: [ids] }.
// As cangas formam as duplas no registro de mergulho e a missão de segurança
// preenche a dupla do kit de primeiros socorros.
import { computed, ref, watch } from 'vue'
import { db, doc, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useGravar } from '@/composables/gravar'
import { MISSOES } from '@/utils/constantes'
import { nomeAluno } from '@/utils/nomes'
import Icone from '@/components/Icone.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()
const podeEditar = computed(() => auth.pode('coordenador'))

const cangas = ref([])
const missoes = ref({})
const alterado = ref(false)

watch(
  () => turma.turma,
  (t) => {
    if (!t || alterado.value) return
    cangas.value = (t.cangas || []).map((c) => ({ numero: c.numero, alunos: [c.alunos?.[0] || '', c.alunos?.[1] || ''] }))
    missoes.value = Object.fromEntries(MISSOES.map((m) => [m, [...(t.missoes?.[m] || [])]]))
  },
  { immediate: true }
)
const marcar = () => (alterado.value = true)

const alunos = computed(() =>
  [...turma.alunosAtivos].sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999))
)
const semCanga = computed(() => {
  const usados = new Set(cangas.value.flatMap((c) => c.alunos))
  return alunos.value.filter((a) => !usados.has(a.id))
})

function formarPelaNumeracao() {
  if (cangas.value.length && !confirm('Refazer todas as cangas pela ordem de numeração dos alunos?')) return
  const lista = []
  for (let i = 0; i < alunos.value.length; i += 2) {
    lista.push({ numero: lista.length + 1, alunos: [alunos.value[i].id, alunos.value[i + 1]?.id || ''] })
  }
  cangas.value = lista
  marcar()
}
function adicionarCanga() {
  cangas.value.push({ numero: cangas.value.length + 1, alunos: ['', ''] })
  marcar()
}
function removerCanga(i) {
  cangas.value.splice(i, 1)
  cangas.value.forEach((c, j) => (c.numero = j + 1))
  marcar()
}

const incluirMissao = ref({})
function adicionarNaMissao(m) {
  const id = incluirMissao.value[m]
  if (id && !missoes.value[m].includes(id)) missoes.value[m].push(id)
  incluirMissao.value[m] = ''
  marcar()
}
function removerDaMissao(m, id) {
  missoes.value[m] = missoes.value[m].filter((x) => x !== id)
  marcar()
}

async function salvar() {
  const dados = {
    cangas: cangas.value
      .map((c) => ({ numero: c.numero, alunos: c.alunos.filter(Boolean) }))
      .filter((c) => c.alunos.length),
    missoes: Object.fromEntries(Object.entries(missoes.value).map(([m, ids]) => [m, ids.filter(Boolean)]))
  }
  const ok = await gravar(() => updateDoc(doc(db, 'turmas', turma.turmaId), dados), { sucesso: 'Cangas e missões salvas.' })
  if (ok) alterado.value = false
}
const nomeDe = (id) => nomeAluno(turma.aluno(id))
const imprimir = () => window.print()
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Cangas e missões</h1>
        <p>As cangas formam as duplas nos mergulhos. A dupla da missão de segurança leva o kit de primeiros socorros em todas as aulas práticas.</p>
      </div>
      <div class="acoes nao-imprimir">
        <button class="btn" @click="imprimir"><Icone nome="imprimir" :tamanho="18" /> Imprimir</button>
        <button v-if="podeEditar" class="btn btn-primario" :disabled="!alterado" @click="salvar">Salvar</button>
      </div>
    </div>

    <div class="duas-colunas">
      <section class="painel sem-padding">
        <header>
          <h2>Cangas</h2>
          <div v-if="podeEditar" class="acoes nao-imprimir">
            <button class="btn btn-p" :disabled="!alunos.length" @click="formarPelaNumeracao">Formar pela numeração</button>
            <button class="btn btn-p" @click="adicionarCanga">Adicionar canga</button>
          </div>
        </header>
        <p v-if="!cangas.length" class="vazio">Nenhuma canga formada.</p>
        <table v-else class="tabela">
          <thead><tr><th>Nº</th><th>Aluno</th><th>Aluno</th><th v-if="podeEditar" class="nao-imprimir"></th></tr></thead>
          <tbody>
            <tr v-for="(c, i) in cangas" :key="i">
              <td class="num">{{ c.numero }}</td>
              <td v-for="p in [0, 1]" :key="p">
                <select v-if="podeEditar" v-model="c.alunos[p]" class="nao-imprimir" @change="marcar">
                  <option value="">—</option>
                  <option v-for="a in alunos" :key="a.id" :value="a.id">{{ a.numero }} {{ nomeAluno(a) }}</option>
                </select>
                <span :class="{ 'so-impressao': podeEditar }">{{ c.alunos[p] ? nomeDe(c.alunos[p]) : '—' }}</span>
              </td>
              <td v-if="podeEditar" class="direita nao-imprimir">
                <button class="btn btn-sutil btn-p" style="color: var(--vermelho)" @click="removerCanga(i)">Remover</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="semCanga.length && cangas.length" class="aviso atencao sem-canga">
          Sem canga: {{ semCanga.map(nomeAluno).join(', ') }}
        </p>
      </section>

      <section class="painel">
        <h2>Missões</h2>
        <ul class="missoes">
          <li v-for="m in MISSOES" :key="m">
            <strong>{{ m }}</strong>
            <div class="nomes">
              <span v-for="id in missoes[m]" :key="id" class="selo">
                {{ nomeDe(id) }}
                <button v-if="podeEditar" type="button" class="remover nao-imprimir" :aria-label="`Remover ${nomeDe(id)}`" @click="removerDaMissao(m, id)">×</button>
              </span>
              <span v-if="!missoes[m]?.length" class="sutil">—</span>
            </div>
            <select v-if="podeEditar" v-model="incluirMissao[m]" class="nao-imprimir" :aria-label="`Incluir aluno em ${m}`" @change="adicionarNaMissao(m)">
              <option value="">Incluir aluno</option>
              <option v-for="a in alunos.filter((x) => !missoes[m]?.includes(x.id))" :key="a.id" :value="a.id">{{ a.numero }} {{ nomeAluno(a) }}</option>
            </select>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.missoes { list-style: none; margin: 0; padding: 0; }
.missoes li { display: grid; gap: 0.35rem; padding: 0.7rem 0; border-top: 1px solid var(--linha); }
.missoes li:first-child { border-top: 0; padding-top: 0; }
.nomes { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.remover { appearance: none; border: 0; background: none; cursor: pointer; font-size: 1rem; line-height: 1; margin-left: 0.2rem; color: inherit; }
.missoes select { max-width: 280px; }
.sem-canga { margin: 0.75rem 1.25rem 1rem; }
.so-impressao { display: none; }
@media print { .so-impressao { display: inline; } }
</style>
