<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { collection, db, deleteDoc, doc, orderBy, query, serverTimestamp } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { AMBIENTES } from '@/utils/constantes'
import { fmtData, fmtMinutos } from '@/utils/datas'
import { atualizarProgressao } from '@/utils/progressao'
import { loteDividido } from '@/utils/lotes'
import { rotuloUd } from '@/utils/curriculo'
import MergulhoRegistro from '@/components/MergulhoRegistro.vue'
import MergulhoEdicao from '@/components/MergulhoEdicao.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const route = useRoute()
const { gravar } = useGravar()

const { itens, carregando } = useColecao(() =>
  turma.turmaId ? query(collection(db, 'turmas', turma.turmaId, 'mergulhos'), orderBy('data', 'desc')) : null
)

const filtroStatus = ref(route.query.status || 'todos')
const filtroFase = ref('')
const filtroAluno = ref('')
const registroAberto = ref(false)
const editando = ref(null)
const marcados = ref(new Set())

const podeRegistrar = computed(() => auth.pode('coordenador', 'instrutor', 'monitor'))
const podeValidar = computed(() => auth.pode('coordenador', 'instrutor'))

const lista = computed(() =>
  itens.value
    .filter((m) => filtroStatus.value === 'todos' || m.status === filtroStatus.value)
    .filter((m) => !filtroFase.value || m.faseId === filtroFase.value)
    .filter((m) => !filtroAluno.value || m.alunoId === filtroAluno.value)
    .sort((a, b) => b.data.localeCompare(a.data) || (b.entrada || '').localeCompare(a.entrada || ''))
)
const pendentesVisiveis = computed(() => lista.value.filter((m) => m.status === 'pendente'))
const totalMinutos = computed(() => lista.value.filter((m) => m.status === 'validado').reduce((s, m) => s + (m.tempoFundo || 0), 0))

function alternar(id) {
  const s = new Set(marcados.value)
  s.has(id) ? s.delete(id) : s.add(id)
  marcados.value = s
}
function marcarTodosPendentes() {
  const todos = pendentesVisiveis.value.every((m) => marcados.value.has(m.id))
  marcados.value = todos ? new Set() : new Set(pendentesVisiveis.value.map((m) => m.id))
}

async function validar(ids) {
  const batch = loteDividido(db)
  for (const id of ids) {
    batch.update(doc(db, 'turmas', turma.turmaId, 'mergulhos', id), {
      status: 'validado',
      validadoPor: auth.uid,
      validadoPorNome: auth.nome,
      validadoEm: serverTimestamp()
    })
  }
  const ok = await gravar(() => batch.commit(), { sucesso: `${ids.length} mergulho${ids.length > 1 ? 's validados' : ' validado'}.` })
  if (ok) {
    marcados.value = new Set()
    atualizarProgressao(turma.turmaId, itens.value.filter((m) => ids.includes(m.id)).map((m) => m.alunoId))
  }
}

async function excluir(m) {
  if (!confirm(`Excluir o registro pendente de ${m.alunoNome} em ${fmtData(m.data)}?`)) return
  await gravar(() => deleteDoc(doc(db, 'turmas', turma.turmaId, 'mergulhos', m.id)), { sucesso: 'Registro excluído.' })
}

function podeEditar(m) {
  if (m.status === 'validado') return podeValidar.value
  return podeValidar.value || m.criadoPor === auth.uid
}
const faseNome = (id) => turma.fase(id)?.nome || '—'
function exercicio(m) {
  const a = turma.assunto(m.assuntoId)
  return a ? `${rotuloUd(a.ud)} – ${a.nome}` : ''
}
function marcas(m) {
  return [m.noturno && 'Noturno', m.roupaSeca && 'Roupa seca', m.embarcado && 'Embarcado'].filter(Boolean).join(', ')
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Logbook de mergulhos</h1>
        <p>
          Registros entram como pendentes e só contam para a progressão depois de validados por um instrutor.
        </p>
      </div>
      <button v-if="podeRegistrar" class="btn btn-primario" @click="registroAberto = true">Registrar mergulho</button>
    </div>

    <div class="filtros">
      <div class="segmentado" role="group" aria-label="Situação">
        <button :class="{ ativo: filtroStatus === 'todos' }" @click="filtroStatus = 'todos'">Todos</button>
        <button :class="{ ativo: filtroStatus === 'pendente' }" @click="filtroStatus = 'pendente'">Pendentes</button>
        <button :class="{ ativo: filtroStatus === 'validado' }" @click="filtroStatus = 'validado'">Validados</button>
      </div>
      <select v-model="filtroFase" aria-label="Fase">
        <option value="">Todas as fases</option>
        <option v-for="f in turma.fases" :key="f.id" :value="f.id">{{ f.nome }}</option>
      </select>
      <select v-model="filtroAluno" aria-label="Aluno">
        <option value="">Todos os alunos</option>
        <option v-for="a in turma.alunos" :key="a.id" :value="a.id">{{ a.nomeGuerra || a.nome }}</option>
      </select>
      <span class="sutil" style="margin-left: auto; font-size: 0.9rem">
        {{ lista.length }} registros, {{ fmtMinutos(totalMinutos) }} de fundo validado
      </span>
    </div>

    <div v-if="podeValidar && marcados.size" class="aviso acao-lote">
      <span>{{ marcados.size }} selecionado{{ marcados.size > 1 ? 's' : '' }}</span>
      <button class="btn btn-primario btn-p" @click="validar([...marcados])">Validar selecionados</button>
    </div>

    <section class="painel sem-padding">
      <EstadoVazio v-if="!carregando && !lista.length" titulo="Nenhum mergulho encontrado" texto="Ajuste os filtros ou registre um novo mergulho." />
      <div v-else class="rolagem">
        <table class="tabela">
          <thead>
            <tr>
              <th v-if="podeValidar" class="centro">
                <input
                  type="checkbox"
                  aria-label="Selecionar pendentes"
                  :checked="pendentesVisiveis.length && pendentesVisiveis.every((m) => marcados.has(m.id))"
                  :disabled="!pendentesVisiveis.length"
                  @change="marcarTodosPendentes"
                />
              </th>
              <th>Data</th>
              <th>Aluno</th>
              <th>Fase</th>
              <th>Local</th>
              <th class="direita">Prof. máx.</th>
              <th class="direita">Fundo</th>
              <th>Dupla</th>
              <th>Situação</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in lista" :key="m.id">
              <td v-if="podeValidar" class="centro">
                <input
                  v-if="m.status === 'pendente'"
                  type="checkbox"
                  :checked="marcados.has(m.id)"
                  :aria-label="`Selecionar ${m.alunoNome}`"
                  @change="alternar(m.id)"
                />
              </td>
              <td class="num">{{ fmtData(m.data) }}<div class="sutil">{{ m.entrada }}<template v-if="m.saida">–{{ m.saida }}</template></div></td>
              <td><RouterLink :to="`/alunos/${m.alunoId}`">{{ m.alunoNome }}</RouterLink></td>
              <td>
                {{ faseNome(m.faseId) }}
                <div v-if="exercicio(m)" class="sutil exercicio">{{ exercicio(m) }}</div>
              </td>
              <td>
                {{ m.local }}<div class="sutil">{{ AMBIENTES[m.ambiente] }}<template v-if="marcas(m)">, {{ marcas(m) }}</template></div>
                <div v-if="m.instrutores?.length" class="sutil">Instr.: {{ m.instrutorNome }}</div>
              </td>
              <td class="direita num">{{ m.profundidadeMax?.toLocaleString('pt-BR') }} m</td>
              <td class="direita num">{{ m.tempoFundo }} min</td>
              <td>{{ m.duplaNome || '—' }}</td>
              <td>
                <span class="selo" :class="m.status === 'validado' ? 'ok' : 'atencao'">
                  {{ m.status === 'validado' ? 'Validado' : 'Pendente' }}
                </span>
                <div v-if="m.status === 'validado'" class="sutil" style="font-size: 0.8rem">{{ m.validadoPorNome }}</div>
                <span v-if="m.retificado" class="selo info" :title="m.ultimaRetificacao?.justificativa">Retificado</span>
                <span v-if="m.avisosSeguranca?.length" class="selo bloqueio" :title="m.avisosSeguranca.join('\n')">
                  Fora do padrão de segurança ({{ m.avisosSeguranca.length }})
                </span>
              </td>
              <td class="direita">
                <div class="acoes" style="justify-content: flex-end; flex-wrap: nowrap">
                  <button v-if="podeValidar && m.status === 'pendente'" class="btn btn-p" @click="validar([m.id])">Validar</button>
                  <button v-if="podeEditar(m)" class="btn btn-sutil btn-p" @click="editando = m">
                    {{ m.status === 'validado' ? 'Retificar' : 'Editar' }}
                  </button>
                  <button v-if="podeValidar && m.status === 'pendente'" class="btn btn-sutil btn-p" style="color: var(--vermelho)" @click="excluir(m)">
                    Excluir
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <MergulhoRegistro :aberto="registroAberto" @fechar="registroAberto = false" />
    <MergulhoEdicao :mergulho="editando" @fechar="editando = null" />
  </div>
</template>

<style scoped>
.exercicio { font-size: 0.8rem; max-width: 16rem; }
.acao-lote { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
</style>
