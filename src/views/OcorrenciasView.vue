<script setup>
import { computed, ref } from 'vue'
import { addDoc, collection, db, doc, orderBy, query, serverTimestamp, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { GRAVIDADES, TIPOS_OCORRENCIA } from '@/utils/constantes'
import { fmtData, hoje } from '@/utils/datas'
import { nomeAluno } from '@/utils/nomes'
import JanelaModal from '@/components/JanelaModal.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()

const { itens, carregando } = useColecao(() =>
  turma.turmaId ? query(collection(db, 'turmas', turma.turmaId, 'ocorrencias'), orderBy('data', 'desc')) : null
)

const filtro = ref('aberta')
const lista = computed(() => itens.value.filter((o) => filtro.value === 'todas' || (o.status || 'aberta') === filtro.value))

const aberto = ref(false)
const form = ref({})
function abrir() {
  form.value = { data: hoje(), tipo: TIPOS_OCORRENCIA[0], gravidade: 'leve', alunoId: '', local: '', descricao: '', providencias: '' }
  aberto.value = true
}
async function salvar() {
  const a = turma.aluno(form.value.alunoId)
  const ok = await gravar(
    () =>
      addDoc(collection(db, 'turmas', turma.turmaId, 'ocorrencias'), {
        ...form.value,
        alunoId: form.value.alunoId || null,
        alunoNome: a ? nomeAluno(a) : null,
        descricao: form.value.descricao.trim(),
        providencias: form.value.providencias.trim(),
        status: 'aberta',
        registradoPor: auth.uid,
        registradoPorNome: auth.nome,
        criadoEm: serverTimestamp()
      }),
    { sucesso: 'Ocorrência registrada.' }
  )
  if (ok) aberto.value = false
}

const encerrando = ref(null)
const desfecho = ref('')
async function encerrar() {
  const ok = await gravar(
    () =>
      updateDoc(doc(db, 'turmas', turma.turmaId, 'ocorrencias', encerrando.value.id), {
        status: 'encerrada',
        desfecho: desfecho.value.trim(),
        encerradoPor: auth.uid,
        encerradoPorNome: auth.nome,
        encerradoEm: serverTimestamp()
      }),
    { sucesso: 'Ocorrência encerrada.' }
  )
  if (ok) {
    encerrando.value = null
    desfecho.value = ''
  }
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Ocorrências</h1>
        <p>Incidentes, falhas de equipamento e quase acidentes durante as atividades do curso.</p>
      </div>
      <button v-if="auth.pode('coordenador', 'instrutor', 'monitor')" class="btn btn-primario" @click="abrir">Registrar ocorrência</button>
    </div>

    <div class="filtros">
      <div class="segmentado" role="group" aria-label="Situação">
        <button :class="{ ativo: filtro === 'aberta' }" @click="filtro = 'aberta'">Abertas</button>
        <button :class="{ ativo: filtro === 'encerrada' }" @click="filtro = 'encerrada'">Encerradas</button>
        <button :class="{ ativo: filtro === 'todas' }" @click="filtro = 'todas'">Todas</button>
      </div>
    </div>

    <EstadoVazio v-if="!carregando && !lista.length" class="painel" titulo="Nenhuma ocorrência nesta situação" />
    <article v-for="o in lista" :key="o.id" class="painel ocorrencia" :class="o.gravidade">
      <header>
        <div>
          <h3>{{ o.tipo }}</h3>
          <small class="sutil">
            {{ fmtData(o.data) }}<template v-if="o.local">, {{ o.local }}</template>. Registrada por {{ o.registradoPorNome }}.
          </small>
        </div>
        <div class="acoes">
          <span class="selo" :class="{ grave: 'bloqueio', moderada: 'atencao', leve: 'info' }[o.gravidade]">{{ GRAVIDADES[o.gravidade] }}</span>
          <span class="selo" :class="o.status === 'encerrada' ? 'ok' : ''">{{ o.status === 'encerrada' ? 'Encerrada' : 'Aberta' }}</span>
        </div>
      </header>
      <p v-if="o.alunoId">Aluno: <RouterLink :to="`/alunos/${o.alunoId}`">{{ o.alunoNome }}</RouterLink></p>
      <p>{{ o.descricao }}</p>
      <p v-if="o.providencias"><strong>Providências:</strong> {{ o.providencias }}</p>
      <p v-if="o.status === 'encerrada'" class="sutil"><strong>Desfecho:</strong> {{ o.desfecho || '—' }} ({{ o.encerradoPorNome }})</p>
      <button
        v-if="o.status !== 'encerrada' && auth.pode('coordenador', 'instrutor')"
        class="btn btn-p"
        @click="encerrando = o"
      >
        Encerrar ocorrência
      </button>
    </article>

    <JanelaModal :aberto="aberto" titulo="Registrar ocorrência" @fechar="aberto = false">
      <form id="form-ocorrencia" class="grade-form" @submit.prevent="salvar">
        <label class="campo"><span>Data <b class="obrig">*</b></span><input v-model="form.data" type="date" required /></label>
        <label class="campo">
          <span>Tipo</span>
          <select v-model="form.tipo"><option v-for="t in TIPOS_OCORRENCIA" :key="t">{{ t }}</option></select>
        </label>
        <label class="campo">
          <span>Gravidade</span>
          <select v-model="form.gravidade"><option v-for="(r, k) in GRAVIDADES" :key="k" :value="k">{{ r }}</option></select>
        </label>
        <label class="campo">
          <span>Aluno envolvido</span>
          <select v-model="form.alunoId">
            <option value="">Nenhum / equipamento</option>
            <option v-for="a in turma.alunosAtivos" :key="a.id" :value="a.id">{{ nomeAluno(a) }}</option>
          </select>
        </label>
        <label class="campo inteiro"><span>Local</span><input v-model="form.local" /></label>
        <label class="campo inteiro">
          <span>O que aconteceu <b class="obrig">*</b></span>
          <textarea v-model="form.descricao" required rows="3"></textarea>
        </label>
        <label class="campo inteiro">
          <span>Providências tomadas</span>
          <textarea v-model="form.providencias" rows="2"></textarea>
        </label>
      </form>
      <template #rodape>
        <button class="btn" @click="aberto = false">Cancelar</button>
        <button class="btn btn-primario" form="form-ocorrencia">Registrar ocorrência</button>
      </template>
    </JanelaModal>

    <JanelaModal :aberto="Boolean(encerrando)" titulo="Encerrar ocorrência" @fechar="encerrando = null">
      <label class="campo">
        <span>Desfecho</span>
        <textarea v-model="desfecho" rows="3" placeholder="Ex.: aluno liberado pelo médico; regulador enviado para manutenção"></textarea>
      </label>
      <template #rodape>
        <button class="btn" @click="encerrando = null">Cancelar</button>
        <button class="btn btn-primario" @click="encerrar">Encerrar ocorrência</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.ocorrencia { border-left: 4px solid var(--prof-3); }
.ocorrencia.moderada { border-left-color: var(--ambar); }
.ocorrencia.grave { border-left-color: var(--vermelho); }
.ocorrencia p { margin: 0.5rem 0; max-width: 80ch; }
</style>
