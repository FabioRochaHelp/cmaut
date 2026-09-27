<script setup>
import { computed, ref } from 'vue'
import { collection, db, deleteDoc, doc, orderBy, query } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { fmtData } from '@/utils/datas'
import { atualizarProgressao } from '@/utils/progressao'
import { NOTA_APROVACAO } from '../../calculo/progressao.js'
import AvaliacaoLancamento from '@/components/AvaliacaoLancamento.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()

const { itens, carregando } = useColecao(() =>
  turma.turmaId ? query(collection(db, 'turmas', turma.turmaId, 'avaliacoes'), orderBy('data', 'desc')) : null
)

const aberto = ref(false)
const filtroFase = ref('')
const filtroMateria = ref('')
const filtroTipo = ref('')
const filtroAluno = ref('')

const lista = computed(() =>
  itens.value
    .filter((a) => !filtroFase.value || a.faseId === filtroFase.value)
    .filter((a) => !filtroMateria.value || a.materiaId === filtroMateria.value)
    .filter((a) => !filtroTipo.value || a.tipo === filtroTipo.value)
    .filter((a) => !filtroAluno.value || a.alunoId === filtroAluno.value)
)

function resultado(a) {
  if (a.tipo === 'teorica') return a.nota?.toLocaleString('pt-BR', { minimumFractionDigits: 1 })
  const aptos = (a.itens || []).filter((i) => i.resultado === 'apto').length
  return `${aptos} de ${(a.itens || []).length} apto${(a.itens || []).length > 1 ? 's' : ''}`
}
function abaixo(a) {
  if (a.tipo === 'teorica' && a.verificacao) return a.nota < NOTA_APROVACAO
  const min = turma.fase(a.faseId)?.criterios?.notaMinima
  if (a.tipo === 'teorica') return min !== null && min !== undefined && min !== '' && a.nota < Number(min)
  return a.resultadoGeral === 'nao_apto'
}

async function excluir(a) {
  if (!confirm(`Excluir a avaliação "${a.titulo}" de ${a.alunoNome}? A exclusão não pode ser desfeita.`)) return
  const ok = await gravar(() => deleteDoc(doc(db, 'turmas', turma.turmaId, 'avaliacoes', a.id)), { sucesso: 'Avaliação excluída.' })
  if (ok) atualizarProgressao(turma.turmaId, [a.alunoId])
}
const faseNome = (id) => turma.fase(id)?.nome || '—'
// Nota: matéria e verificação; prática (ou nota antiga): fase
function origem(a) {
  if (a.materiaId) return turma.materia(a.materiaId)?.nome || a.materiaId
  return faseNome(a.faseId)
}
function rotuloTipo(a) {
  if (a.tipo === 'pratica') return 'Prática'
  return a.verificacao || 'Nota (sem verificação)'
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Avaliações</h1>
        <p>
          Notas por matéria como VC, VE ou VF: média = (VC + 2 × VE) / 3, dispensa da VF com 7 e aprovação com 5. Nas práticas, vale qualquer
          "apto" em cada habilidade.
        </p>
      </div>
      <button v-if="auth.pode('coordenador', 'instrutor')" class="btn btn-primario" @click="aberto = true">Lançar avaliação</button>
    </div>

    <div class="filtros">
      <select v-model="filtroFase" aria-label="Fase">
        <option value="">Todas as fases</option>
        <option v-for="f in turma.fases" :key="f.id" :value="f.id">{{ f.nome }}</option>
      </select>
      <select v-if="turma.materias.length" v-model="filtroMateria" aria-label="Matéria">
        <option value="">Todas as matérias</option>
        <option v-for="m in turma.materias" :key="m.id" :value="m.id">{{ m.nome }}</option>
      </select>
      <select v-model="filtroTipo" aria-label="Tipo">
        <option value="">Notas e práticas</option>
        <option value="teorica">Notas</option>
        <option value="pratica">Práticas</option>
      </select>
      <select v-model="filtroAluno" aria-label="Aluno">
        <option value="">Todos os alunos</option>
        <option v-for="a in turma.alunos" :key="a.id" :value="a.id">{{ a.nomeGuerra || a.nome }}</option>
      </select>
    </div>

    <section class="painel sem-padding">
      <EstadoVazio v-if="!carregando && !lista.length" titulo="Nenhuma avaliação lançada" />
      <div v-else class="rolagem">
        <table class="tabela">
          <thead>
            <tr>
              <th>Data</th><th>Aluno</th><th>Matéria / fase</th><th>Avaliação</th><th>Tentativa</th>
              <th class="direita">Resultado</th><th>Avaliador</th><th v-if="auth.pode('coordenador')"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in lista" :key="a.id">
              <td class="num">{{ fmtData(a.data) }}</td>
              <td><RouterLink :to="`/alunos/${a.alunoId}`">{{ a.alunoNome }}</RouterLink></td>
              <td>{{ origem(a) }}</td>
              <td>{{ a.titulo }}<div class="sutil">{{ rotuloTipo(a) }}</div></td>
              <td class="num">{{ a.tipo === 'pratica' || !a.verificacao ? `${a.tentativa || 1}ª` : '—' }}</td>
              <td class="direita num">
                <strong :style="{ color: abaixo(a) ? 'var(--vermelho)' : 'inherit' }">{{ resultado(a) }}</strong>
              </td>
              <td>{{ a.lancadoPorNome }}</td>
              <td v-if="auth.pode('coordenador')" class="direita">
                <button class="btn btn-sutil btn-p" style="color: var(--vermelho)" @click="excluir(a)">Excluir</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AvaliacaoLancamento :aberto="aberto" :existentes="itens" @fechar="aberto = false" />
  </div>
</template>
