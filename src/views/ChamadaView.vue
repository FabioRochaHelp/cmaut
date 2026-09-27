<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { collection, db, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { TIPOS_ATIVIDADE } from '@/utils/constantes'
import { fmtData, hoje } from '@/utils/datas'
import { nomeAluno, rotuloDocente } from '@/utils/nomes'
import { rotuloUd } from '@/utils/curriculo'
import { atualizarProgressao } from '@/utils/progressao'
import JanelaModal from '@/components/JanelaModal.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()

const { itens: atividades } = useColecao(() =>
  turma.turmaId ? query(collection(db, 'turmas', turma.turmaId, 'atividades'), orderBy('data', 'desc')) : null
)

const selecionadaId = ref(null)
const selecionada = computed(() => atividades.value.find((a) => a.id === selecionadaId.value) || null)
watch(atividades, (lista) => {
  if (!selecionadaId.value && lista.length) {
    selecionadaId.value = (lista.find((a) => a.data === hoje()) || lista[0]).id
  }
})

// ---------- Frequência da atividade selecionada ----------
const registros = ref({})
const justificativas = ref({})
const salvoNoServidor = ref({})
let pararFreq = null
watch(
  selecionadaId,
  (id) => {
    pararFreq?.()
    registros.value = {}
    justificativas.value = {}
    salvoNoServidor.value = {}
    if (!id) return
    pararFreq = onSnapshot(doc(db, 'turmas', turma.turmaId, 'frequencias', id), (s) => {
      const d = s.exists() ? s.data() : {}
      // Não sobrescreve uma chamada em andamento neste aparelho
      if (!alterado.value) {
        registros.value = { ...(d.registros || {}) }
        justificativas.value = { ...(d.justificativas || {}) }
      }
      salvoNoServidor.value = { ...(d.registros || {}) }
    })
  },
  { immediate: true }
)

onBeforeUnmount(() => pararFreq?.())

const alunos = computed(() =>
  [...turma.alunosAtivos].sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999))
)
const contagem = computed(() => {
  const c = { P: 0, F: 0, J: 0, vazio: 0 }
  for (const a of alunos.value) c[registros.value[a.id] || 'vazio']++
  return c
})
const alterado = computed(() => alunos.value.some((a) => (registros.value[a.id] || '') !== (salvoNoServidor.value[a.id] || '')))

function marcar(alunoId, valor) {
  registros.value = { ...registros.value, [alunoId]: registros.value[alunoId] === valor ? undefined : valor }
  if (!registros.value[alunoId]) delete registros.value[alunoId]
}
function todosPresentes() {
  const r = { ...registros.value }
  for (const a of alunos.value) if (!r[a.id]) r[a.id] = 'P'
  registros.value = r
}

async function salvarChamada() {
  const id = selecionadaId.value
  const just = Object.fromEntries(
    Object.entries(justificativas.value).filter(([k, v]) => registros.value[k] === 'J' && v?.trim())
  )
  const ok = await gravar(
    () =>
      setDoc(doc(db, 'turmas', turma.turmaId, 'frequencias', id), {
        atividadeId: id,
        data: selecionada.value?.data || hoje(),
        registros: { ...registros.value },
        justificativas: just,
        atualizadoPor: auth.uid,
        atualizadoPorNome: auth.nome,
        atualizadoEm: serverTimestamp()
      }),
    { sucesso: 'Chamada salva.' }
  )
  if (ok) atualizarProgressao(turma.turmaId, Object.keys(registros.value))
}

// ---------- Nova atividade / edição ----------
// tempos: horas-aula (tempos de 45 min); assuntoId: assunto do currículo do CEP
const novaAberta = ref(false)
const nova = ref({})
const editandoId = ref(null)
function abrirNova() {
  editandoId.value = null
  nova.value = {
    titulo: '', tipo: 'aula', data: hoje(), horario: '', tempos: 1, assuntoId: '', docentes: '', local: '',
    faseId: turma.fases[0]?.id || ''
  }
  novaAberta.value = true
}
function abrirEdicao() {
  const a = selecionada.value
  editandoId.value = a.id
  nova.value = {
    titulo: a.titulo || '', tipo: a.tipo || 'aula', data: a.data, horario: a.horario || '', tempos: a.tempos ?? '',
    assuntoId: a.assuntoId || '', docentes: a.docentes || '', local: a.local || '', faseId: a.faseId || ''
  }
  novaAberta.value = true
}

// Assuntos agrupados por matéria e UD para o seletor
const gruposAssuntos = computed(() =>
  turma.materias.flatMap((m) =>
    m.uds.map((ud) => ({ rotulo: `${m.numero}. ${m.nome} – ${rotuloUd(ud)} ${ud.nome}`, assuntos: ud.assuntos }))
  )
)
function aoEscolherAssunto() {
  const a = turma.assunto(nova.value.assuntoId)
  if (a && !nova.value.titulo.trim()) nova.value.titulo = a.nome
}

async function salvarAtividade() {
  const dados = {
    ...nova.value,
    titulo: nova.value.titulo.trim(),
    docentes: nova.value.docentes.trim(),
    tempos: Number(nova.value.tempos) || 0
  }
  if (editandoId.value) {
    const id = editandoId.value
    const ok = await gravar(() => updateDoc(doc(db, 'turmas', turma.turmaId, 'atividades', id), dados), {
      sucesso: 'Atividade atualizada.'
    })
    if (ok) {
      novaAberta.value = false
      // As horas-aula da atividade entram na frequência de todos os alunos
      atualizarProgressao(turma.turmaId)
    }
    return
  }
  const ref_ = doc(collection(db, 'turmas', turma.turmaId, 'atividades'))
  const ok = await gravar(
    () =>
      setDoc(ref_, {
        ...dados,
        criadoPor: auth.uid,
        criadoPorNome: auth.nome,
        criadoEm: serverTimestamp()
      }),
    { sucesso: 'Atividade criada.' }
  )
  if (ok) {
    novaAberta.value = false
    selecionadaId.value = ref_.id
  }
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Chamada</h1>
        <p>Registre a presença por atividade. Funciona sem internet: a chamada é enviada quando o sinal voltar.</p>
      </div>
      <button v-if="auth.pode('coordenador', 'instrutor')" class="btn btn-primario" @click="abrirNova">Nova atividade</button>
    </div>

    <EstadoVazio
      v-if="!atividades.length"
      class="painel"
      titulo="Nenhuma atividade cadastrada"
      texto="Crie a atividade do dia (aula, prática em piscina, mergulho) para fazer a chamada."
    />

    <template v-else>
      <div class="filtros">
        <select v-model="selecionadaId" aria-label="Atividade" class="seletor">
          <option v-for="a in atividades" :key="a.id" :value="a.id">
            {{ fmtData(a.data) }} {{ a.horario }} – {{ a.titulo }}{{ a.tempos ? ` (${a.tempos} h-a)` : '' }}
          </option>
        </select>
      </div>

      <section v-if="selecionada" class="painel sem-padding">
        <header>
          <div>
            <h2>{{ selecionada.titulo }}</h2>
            <small class="sutil">
              {{ TIPOS_ATIVIDADE[selecionada.tipo] }}, {{ fmtData(selecionada.data) }}
              <template v-if="selecionada.local">, {{ selecionada.local }}</template>
              <template v-if="selecionada.tempos">, {{ selecionada.tempos }} h-a</template>
              <template v-if="selecionada.docentes">, {{ selecionada.docentes }}</template>
            </small>
            <small v-if="turma.assunto(selecionada.assuntoId)" class="sutil assunto">
              {{ turma.assunto(selecionada.assuntoId).materia.nome }} – {{ rotuloUd(turma.assunto(selecionada.assuntoId).ud) }}:
              {{ turma.assunto(selecionada.assuntoId).nome }}
            </small>
            <small v-else-if="turma.curriculo && !selecionada.tempos" class="aviso-inline">
              Sem horas-aula informadas: esta atividade não conta na frequência em h-a.
            </small>
          </div>
          <div class="placar num" aria-live="polite">
            <span class="p">{{ contagem.P }} presentes</span>
            <span class="f">{{ contagem.F }} faltas</span>
            <span class="j">{{ contagem.J }} justificadas</span>
            <span v-if="contagem.vazio" class="v">{{ contagem.vazio }} sem registro</span>
          </div>
        </header>

        <div class="barra">
          <button class="btn btn-p" @click="todosPresentes">Marcar restantes como presentes</button>
          <button v-if="auth.pode('coordenador', 'instrutor')" class="btn btn-p btn-sutil" @click="abrirEdicao">Editar atividade</button>
        </div>

        <ul class="lista">
          <li v-for="a in alunos" :key="a.id" :class="registros[a.id]">
            <div class="nome">
              <span class="num">{{ a.numero }}</span>
              <strong>{{ nomeAluno(a) }}</strong>
            </div>
            <div class="marcacao" role="group" :aria-label="`Presença de ${nomeAluno(a)}`">
              <button :class="{ ativo: registros[a.id] === 'P' }" class="bp" @click="marcar(a.id, 'P')">Presente</button>
              <button :class="{ ativo: registros[a.id] === 'F' }" class="bf" @click="marcar(a.id, 'F')">Falta</button>
              <button :class="{ ativo: registros[a.id] === 'J' }" class="bj" @click="marcar(a.id, 'J')">Justif.</button>
            </div>
            <input
              v-if="registros[a.id] === 'J'"
              v-model="justificativas[a.id]"
              class="justificativa"
              placeholder="Motivo da justificativa"
            />
          </li>
        </ul>

        <div class="rodape-chamada">
          <span v-if="alterado" class="sutil">Há alterações não salvas.</span>
          <button class="btn btn-primario" :disabled="!alterado" @click="salvarChamada">Salvar chamada</button>
        </div>
      </section>
    </template>

    <JanelaModal :aberto="novaAberta" :titulo="editandoId ? 'Editar atividade' : 'Nova atividade'" @fechar="novaAberta = false">
      <form id="form-atividade" class="grade-form" @submit.prevent="salvarAtividade">
        <label v-if="turma.curriculo" class="campo inteiro">
          <span>Assunto do currículo</span>
          <select v-model="nova.assuntoId" @change="aoEscolherAssunto">
            <option value="">Sem assunto (avaliação, administração, outro)</option>
            <optgroup v-for="g in gruposAssuntos" :key="g.rotulo" :label="g.rotulo">
              <option v-for="a in g.assuntos" :key="a.id" :value="a.id">{{ a.nome }} ({{ a.ch }} h-a)</option>
            </optgroup>
          </select>
        </label>
        <label class="campo inteiro">
          <span>Título <b class="obrig">*</b></span>
          <input v-model="nova.titulo" required placeholder="Ex.: Física aplicada ao mergulho" />
        </label>
        <label class="campo">
          <span>Tipo</span>
          <select v-model="nova.tipo">
            <option v-for="(r, k) in TIPOS_ATIVIDADE" :key="k" :value="k">{{ r }}</option>
          </select>
        </label>
        <label class="campo">
          <span>Fase</span>
          <select v-model="nova.faseId">
            <option value="">Sem fase</option>
            <option v-for="f in turma.fases" :key="f.id" :value="f.id">{{ f.nome }}</option>
          </select>
        </label>
        <label class="campo">
          <span>Data <b class="obrig">*</b></span>
          <input v-model="nova.data" type="date" required />
        </label>
        <label class="campo">
          <span>Horário de início</span>
          <input v-model="nova.horario" type="time" />
        </label>
        <label class="campo">
          <span>Horas-aula (tempos) <b v-if="turma.curriculo" class="obrig">*</b></span>
          <input v-model="nova.tempos" type="number" min="0" max="16" :required="!!turma.curriculo" />
          <small>Tempos de 45 min. Dia integral: 9; sexta: 5.</small>
        </label>
        <label class="campo">
          <span>Docentes</span>
          <input v-model="nova.docentes" list="lista-docentes" placeholder="Ex.: Cap Franco, Sgt Aguilera" />
          <datalist id="lista-docentes">
            <option v-for="d in turma.docentes" :key="d.id" :value="rotuloDocente(d)" />
          </datalist>
        </label>
        <label class="campo inteiro">
          <span>Local</span>
          <input v-model="nova.local" placeholder="Ex.: Piscina do 14º GB" />
        </label>
      </form>
      <template #rodape>
        <button class="btn" @click="novaAberta = false">Cancelar</button>
        <button class="btn btn-primario" form="form-atividade">{{ editandoId ? 'Salvar' : 'Criar atividade' }}</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.seletor { max-width: 560px; }
.placar { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; font-size: 0.88rem; font-weight: 500; }
.placar .p { color: var(--verde); }
.placar .f { color: var(--vermelho); }
.placar .j { color: var(--ambar); }
.placar .v { color: var(--texto-3); }
.barra { padding: 0.75rem 1.25rem 0; display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: space-between; }
.assunto { display: block; margin-top: 0.15rem; }
.aviso-inline { display: block; margin-top: 0.15rem; color: var(--ambar); }
.lista { list-style: none; margin: 0.75rem 0 0; padding: 0; }
.lista li {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center;
  padding: 0.6rem 1.25rem; border-top: 1px solid var(--linha); border-left: 4px solid transparent;
}
.lista li.P { border-left-color: var(--verde); }
.lista li.F { border-left-color: var(--vermelho); background: #fff8f9; }
.lista li.J { border-left-color: var(--ambar); }
.nome { display: flex; gap: 0.6rem; align-items: baseline; min-width: 0; }
.nome .num { color: var(--texto-3); font-weight: 600; min-width: 1.6rem; }
.marcacao { display: inline-flex; border: 1px solid var(--linha-forte); border-radius: var(--raio-p); overflow: hidden; }
.marcacao button {
  appearance: none; border: 0; background: var(--superficie); min-height: 2.75rem; min-width: 5.2rem;
  font: 500 0.9rem var(--fonte); color: var(--texto-2); cursor: pointer;
}
.marcacao button + button { border-left: 1px solid var(--linha-forte); }
.marcacao .bp.ativo { background: var(--verde); color: #fff; }
.marcacao .bf.ativo { background: var(--vermelho); color: #fff; }
.marcacao .bj.ativo { background: var(--ambar); color: #fff; }
.justificativa { grid-column: 1 / -1; }
.rodape-chamada {
  position: sticky; bottom: 0; display: flex; justify-content: flex-end; align-items: center; gap: 1rem;
  padding: 0.9rem 1.25rem; border-top: 1px solid var(--linha); background: var(--superficie);
}
@media (max-width: 900px) { .rodape-chamada { bottom: 4.2rem; } }
@media (max-width: 560px) {
  .lista li { grid-template-columns: 1fr; }
  .marcacao { width: 100%; }
  .marcacao button { flex: 1; min-width: 0; }
}
</style>
