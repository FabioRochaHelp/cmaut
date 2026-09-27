<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { collection, db, doc, serverTimestamp, writeBatch } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useGravar } from '@/composables/gravar'
import { FASES_SUGERIDAS } from '@/utils/constantes'
import { CEP_2011 } from '@/utils/curriculo'
import { fmtData, hoje } from '@/utils/datas'
import JanelaModal from '@/components/JanelaModal.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const router = useRouter()
const { gravar } = useGravar()

const aberto = ref(false)
const form = ref({})
function abrir() {
  form.value = {
    nome: `Curso de Mergulho Autônomo ${new Date().getFullYear()}`,
    local: '14º GB – Presidente Prudente',
    inicio: hoje(),
    fim: '',
    limiteFaltas: 5,
    criarFases: true,
    aplicarCurriculo: true
  }
  aberto.value = true
}

async function criar() {
  const { criarFases, aplicarCurriculo, ...dados } = form.value
  const batch = writeBatch(db)
  const turmaRef = doc(collection(db, 'turmas'))
  batch.set(turmaRef, {
    ...dados,
    nome: dados.nome.trim(),
    limiteFaltas: Number(dados.limiteFaltas) || 0,
    status: 'ativa',
    ...(aplicarCurriculo ? { curriculo: CEP_2011 } : {}),
    criadoEm: serverTimestamp()
  })
  if (criarFases) {
    FASES_SUGERIDAS.forEach((f, i) => batch.set(doc(collection(turmaRef, 'fases')), { ...f, ordem: i + 1 }))
  }
  const ok = await gravar(() => batch.commit(), { sucesso: 'Turma criada.' })
  if (ok) {
    aberto.value = false
    turma.selecionar(turmaRef.id)
    router.push('/configuracao')
  }
}

function abrirTurma(t) {
  turma.selecionar(t.id)
  router.push('/painel')
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Turmas</h1>
        <p>Cada edição do curso é uma turma, com suas próprias fases, alunos e equipe.</p>
      </div>
      <button class="btn btn-primario" @click="abrir">Nova turma</button>
    </div>

    <section class="painel sem-padding">
      <EstadoVazio v-if="!turma.turmas.length" titulo="Nenhuma turma criada" texto="Crie a turma atual do curso para começar.">
        <button class="btn btn-primario" @click="abrir">Nova turma</button>
      </EstadoVazio>
      <div v-else class="rolagem">
        <table class="tabela">
          <thead><tr><th>Turma</th><th>Local</th><th>Período</th><th>Limite de faltas</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            <tr v-for="t in turma.turmas" :key="t.id">
              <td>
                <strong>{{ t.nome }}</strong>
                <span v-if="t.id === turma.turmaId" class="selo info" style="margin-left: 0.5rem">Selecionada</span>
              </td>
              <td>{{ t.local }}</td>
              <td class="num">{{ fmtData(t.inicio) }} a {{ fmtData(t.fim) }}</td>
              <td class="num">{{ t.limiteFaltas }}</td>
              <td><span class="selo" :class="t.status === 'encerrada' ? '' : 'ok'">{{ t.status === 'encerrada' ? 'Encerrada' : 'Ativa' }}</span></td>
              <td class="direita"><button class="btn btn-p" @click="abrirTurma(t)">Abrir</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <JanelaModal :aberto="aberto" titulo="Nova turma" @fechar="aberto = false">
      <form id="form-turma" class="grade-form" @submit.prevent="criar">
        <label class="campo inteiro"><span>Nome <b class="obrig">*</b></span><input v-model="form.nome" required /></label>
        <label class="campo inteiro"><span>Local</span><input v-model="form.local" /></label>
        <label class="campo"><span>Início <b class="obrig">*</b></span><input v-model="form.inicio" type="date" required /></label>
        <label class="campo"><span>Término previsto</span><input v-model="form.fim" type="date" /></label>
        <label class="campo">
          <span>Limite de faltas</span>
          <input v-model="form.limiteFaltas" type="number" min="0" />
          <small>Usado nos alertas só em turmas sem currículo. Com currículo, vale o mínimo de 75% da carga horária.</small>
        </label>
        <label class="opcao inteiro">
          <input v-model="form.aplicarCurriculo" type="checkbox" />
          Aplicar o currículo do CEP de Mergulho Autônomo (222 h-a, 3 matérias)
        </label>
        <label class="opcao inteiro">
          <input v-model="form.criarFases" type="checkbox" />
          Criar as {{ FASES_SUGERIDAS.length }} fases sugeridas pelo CEP (você ajusta os critérios em seguida)
        </label>
      </form>
      <template #rodape>
        <button class="btn" @click="aberto = false">Cancelar</button>
        <button class="btn btn-primario" form="form-turma">Criar turma</button>
      </template>
    </JanelaModal>
  </div>
</template>
