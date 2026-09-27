<script setup>
import { computed, ref, watch } from 'vue'
import { collection, db, doc, serverTimestamp } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useGravar } from '@/composables/gravar'
import { useUiStore } from '@/stores/ui'
import { hoje } from '@/utils/datas'
import { nomeAluno } from '@/utils/nomes'
import { atualizarProgressao } from '@/utils/progressao'
import { loteDividido } from '@/utils/lotes'
import { fmtNota } from '@/utils/notas'
import { calcularNotas, NOTA_DISPENSA_VF } from '../../calculo/progressao.js'
import JanelaModal from './JanelaModal.vue'

const props = defineProps({ aberto: Boolean, existentes: { type: Array, default: () => [] } })
const emit = defineEmits(['fechar'])
const turma = useTurmaStore()
const auth = useAuthStore()
const ui = useUiStore()
const { gravar } = useGravar()

// "teorica" = nota de 0 a 10 por matéria (VC, VE ou VF); "pratica" = checklist de habilidades
const tipo = ref('teorica')
const base = ref({})
const notas = ref({})
const alunoPratica = ref('')
const itens = ref([])
const novoItem = ref('')
const salvando = ref(false)

const alunos = computed(() => [...turma.alunosAtivos].sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999)))
const materia = computed(() => turma.materia(base.value.materiaId))
const verificacoesDaMateria = computed(() => [...(materia.value?.verificacoes || ['VC', 'VE']), 'VF'])

watch(
  () => props.aberto,
  (v) => {
    if (!v) return
    tipo.value = turma.curriculo ? 'teorica' : 'pratica'
    base.value = {
      faseId: '',
      materiaId: turma.materias[0]?.id || '',
      verificacao: 'VC',
      titulo: '',
      data: hoje(),
      observacao: ''
    }
    notas.value = {}
    alunoPratica.value = ''
    carregarItens()
  }
)
watch(tipo, (t) => {
  if (t === 'pratica' && !base.value.faseId) base.value.faseId = turma.fases[0]?.id || ''
})
watch(() => base.value.faseId, carregarItens)
watch(
  () => [base.value.materiaId, base.value.verificacao],
  () => {
    if (!verificacoesDaMateria.value.includes(base.value.verificacao)) base.value.verificacao = verificacoesDaMateria.value[0]
    if (base.value.verificacao === 'VF' && materia.value) base.value.titulo = `VF – ${materia.value.nome}`
    else if (base.value.titulo.startsWith('VF – ')) base.value.titulo = ''
    notas.value = {}
  }
)

function carregarItens() {
  itens.value = (turma.fase(base.value.faseId)?.criterios?.habilidades || []).map((h) => ({ habilidade: h, resultado: '' }))
}
function adicionarItem() {
  const h = novoItem.value.trim()
  if (!h) return
  itens.value.push({ habilidade: h, resultado: 'apto' })
  novoItem.value = ''
}

const normalizar = (s) => String(s || '').trim().toLowerCase()

// Sugere títulos já usados (mantém a mesma grafia entre os alunos)
const titulosUsados = computed(() => [
  ...new Set(
    props.existentes
      .filter((a) =>
        tipo.value === 'teorica'
          ? a.materiaId === base.value.materiaId && a.verificacao === base.value.verificacao
          : a.tipo === 'pratica' && a.faseId === base.value.faseId
      )
      .map((a) => a.titulo)
  )
])

// Situação atual de cada aluno na matéria escolhida
const notasAtuais = computed(() => {
  const mapa = {}
  for (const a of alunos.value) {
    const doAluno = props.existentes.filter((x) => x.alunoId === a.id)
    mapa[a.id] = calcularNotas(doAluno, turma.materias).materias[base.value.materiaId] || null
  }
  return mapa
})

// Motivo para não aceitar nota do aluno nesta verificação (null = pode lançar)
function bloqueio(alunoId) {
  const atual = notasAtuais.value[alunoId]
  const v = base.value.verificacao
  if (v === 'VF') {
    if (!atual || atual.situacao === 'sem_nota') return 'Sem VC/VE na matéria'
    if (atual.situacao === 'dispensado') return `Dispensado (média ${fmtNota(atual.media)})`
    if (atual.vf !== null) return 'VF já lançada'
    return null
  }
  if (atual?.vf !== null && atual?.vf !== undefined) return 'Matéria encerrada com VF'
  const t = normalizar(base.value.titulo)
  const repetida = props.existentes.some(
    (x) =>
      x.alunoId === alunoId && x.materiaId === base.value.materiaId && x.verificacao === v && normalizar(x.titulo) === t
  )
  // A VF é a única segunda chance: a mesma verificação não é refeita
  return t && repetida ? 'Já lançada' : null
}

function tentativa(alunoId) {
  const t = normalizar(base.value.titulo)
  return (
    props.existentes.filter(
      (a) => a.alunoId === alunoId && a.faseId === base.value.faseId && a.tipo === 'pratica' && normalizar(a.titulo) === t
    ).length + 1
  )
}

function registroBase(alunoId) {
  return {
    alunoId,
    alunoNome: nomeAluno(turma.aluno(alunoId)),
    faseId: base.value.faseId || '',
    tipo: tipo.value,
    titulo: base.value.titulo.trim(),
    data: base.value.data,
    observacao: base.value.observacao.trim(),
    lancadoPor: auth.uid,
    lancadoPorNome: auth.nome,
    criadoEm: serverTimestamp()
  }
}

async function salvar() {
  const batch = loteDividido(db)
  const col = collection(db, 'turmas', turma.turmaId, 'avaliacoes')
  let qtd = 0
  const afetados = []

  if (tipo.value === 'teorica') {
    if (!base.value.materiaId) {
      ui.avisar('Selecione a matéria.', 'erro')
      return
    }
    for (const a of alunos.value) {
      const bruto = notas.value[a.id]
      if (bruto === '' || bruto === undefined || bruto === null || bloqueio(a.id)) continue
      const nota = Number(String(bruto).replace(',', '.'))
      if (!Number.isFinite(nota) || nota < 0 || nota > 10) {
        ui.avisar(`Nota inválida para ${nomeAluno(a)}. Use valores de 0 a 10.`, 'erro')
        return
      }
      batch.set(doc(col), {
        ...registroBase(a.id),
        materiaId: base.value.materiaId,
        verificacao: base.value.verificacao,
        nota
      })
      afetados.push(a.id)
      qtd++
    }
    if (!qtd) {
      ui.avisar('Informe a nota de ao menos um aluno.', 'erro')
      return
    }
  } else {
    if (!alunoPratica.value) {
      ui.avisar('Selecione o aluno avaliado.', 'erro')
      return
    }
    const avaliados = itens.value.filter((i) => i.resultado)
    if (!avaliados.length) {
      ui.avisar('Marque o resultado de ao menos uma habilidade.', 'erro')
      return
    }
    batch.set(doc(col), {
      ...registroBase(alunoPratica.value),
      tentativa: tentativa(alunoPratica.value),
      itens: avaliados.map((i) => ({ habilidade: i.habilidade, resultado: i.resultado })),
      resultadoGeral: avaliados.every((i) => i.resultado === 'apto') ? 'apto' : 'nao_apto'
    })
    afetados.push(alunoPratica.value)
    qtd = 1
  }

  salvando.value = true
  const ok = await gravar(() => batch.commit(), { sucesso: `${qtd} avaliação${qtd > 1 ? 'ões lançadas' : ' lançada'}.` })
  salvando.value = false
  if (ok) {
    atualizarProgressao(turma.turmaId, afetados)
    emit('fechar')
  }
}
</script>

<template>
  <JanelaModal :aberto="aberto" titulo="Lançar avaliação" largura="820px" @fechar="emit('fechar')">
    <form id="form-avaliacao" @submit.prevent="salvar">
      <div class="segmentado" role="group" aria-label="Tipo de avaliação" style="margin-bottom: 1rem">
        <button type="button" :class="{ ativo: tipo === 'teorica' }" @click="tipo = 'teorica'">Nota (VC / VE / VF)</button>
        <button type="button" :class="{ ativo: tipo === 'pratica' }" @click="tipo = 'pratica'">Prática (habilidades)</button>
      </div>

      <p v-if="tipo === 'teorica' && !turma.curriculo" class="aviso atencao">
        Para lançar notas, a coordenação precisa aplicar o currículo do CEP à turma (menu Currículo).
      </p>

      <div v-else class="grade-form">
        <template v-if="tipo === 'teorica'">
          <label class="campo">
            <span>Matéria <b class="obrig">*</b></span>
            <select v-model="base.materiaId" required>
              <option v-for="m in turma.materias" :key="m.id" :value="m.id">{{ m.numero }}. {{ m.nome }}</option>
            </select>
          </label>
          <label class="campo">
            <span>Verificação <b class="obrig">*</b></span>
            <select v-model="base.verificacao" required>
              <option v-for="v in verificacoesDaMateria" :key="v" :value="v">
                {{ { VC: 'VC – Verificação corrente', VE: 'VE – Verificação especial', VF: 'VF – Verificação final' }[v] }}
              </option>
            </select>
          </label>
        </template>
        <label class="campo">
          <span>Fase <b v-if="tipo === 'pratica'" class="obrig">*</b></span>
          <select v-model="base.faseId" :required="tipo === 'pratica'">
            <option v-if="tipo === 'teorica'" value="">Sem fase</option>
            <option v-for="f in turma.fases" :key="f.id" :value="f.id">{{ f.nome }}</option>
          </select>
          <small v-if="tipo === 'teorica'">Só se a nota também contar para a nota mínima de uma fase.</small>
        </label>
        <label class="campo">
          <span>{{ tipo === 'teorica' ? 'Prova' : 'Teste prático' }} <b class="obrig">*</b></span>
          <input v-model="base.titulo" list="titulos-usados" required :placeholder="tipo === 'teorica' ? 'Ex.: Prova da 1ª semana' : 'Ex.: Teste de habilidades em piscina'" />
          <datalist id="titulos-usados"><option v-for="t in titulosUsados" :key="t" :value="t" /></datalist>
          <small v-if="tipo === 'pratica'">Use o mesmo nome em uma nova tentativa.</small>
        </label>
        <label class="campo">
          <span>Data <b class="obrig">*</b></span>
          <input v-model="base.data" type="date" required />
        </label>
      </div>

      <!-- Nota: toda a turma -->
      <div v-if="tipo === 'teorica' && turma.curriculo" class="rolagem" style="margin-top: 1rem">
        <p class="sutil" style="font-size: 0.88rem">
          <template v-if="base.verificacao === 'VF'">
            Só fazem VF os alunos com média da matéria abaixo de {{ NOTA_DISPENSA_VF }}. Nota final = (média + VF) / 2; aprovado com 5.
          </template>
          <template v-else>
            Média da matéria = (VC + 2 × VE) / 3. Com {{ NOTA_DISPENSA_VF }} ou mais, o aluno é dispensado da VF.
            Não há nova tentativa da mesma prova: a segunda chance é a VF.
          </template>
          Deixe em branco quem não fez a prova.
        </p>
        <table class="tabela">
          <thead><tr><th>Nº</th><th>Aluno</th><th>Média atual</th><th style="width: 8rem">Nota</th></tr></thead>
          <tbody>
            <tr v-for="a in alunos" :key="a.id" :class="{ bloqueado: bloqueio(a.id) }">
              <td class="num">{{ a.numero }}</td>
              <td>{{ nomeAluno(a) }}</td>
              <td class="num">{{ fmtNota(notasAtuais[a.id]?.media) }}</td>
              <td>
                <span v-if="bloqueio(a.id)" class="sutil motivo">{{ bloqueio(a.id) }}</span>
                <input v-else v-model="notas[a.id]" inputmode="decimal" placeholder="0 a 10" :aria-label="`Nota de ${nomeAluno(a)}`" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Prática: checklist de um aluno -->
      <div v-else-if="tipo === 'pratica'" style="margin-top: 1rem">
        <label class="campo" style="max-width: 420px">
          <span>Aluno avaliado <b class="obrig">*</b></span>
          <select v-model="alunoPratica" required>
            <option value="" disabled>Selecione</option>
            <option v-for="a in alunos" :key="a.id" :value="a.id">{{ a.numero }} {{ nomeAluno(a) }}</option>
          </select>
        </label>
        <p v-if="alunoPratica && base.titulo" class="sutil" style="margin-top: 0.5rem">{{ tentativa(alunoPratica) }}ª tentativa neste teste.</p>

        <ul class="checklist">
          <li v-for="(i, idx) in itens" :key="idx">
            <span>{{ i.habilidade }}</span>
            <div class="segmentado">
              <button type="button" :class="{ ativo: i.resultado === 'apto', apto: true }" @click="i.resultado = i.resultado === 'apto' ? '' : 'apto'">Apto</button>
              <button type="button" :class="{ ativo: i.resultado === 'nao_apto', inapto: true }" @click="i.resultado = i.resultado === 'nao_apto' ? '' : 'nao_apto'">Não apto</button>
            </div>
          </li>
        </ul>
        <div class="acoes">
          <input v-model="novoItem" placeholder="Outra habilidade avaliada" style="max-width: 320px" @keydown.enter.prevent="adicionarItem" />
          <button type="button" class="btn" @click="adicionarItem">Adicionar</button>
        </div>
        <p class="sutil" style="font-size: 0.85rem; margin-top: 0.5rem">Habilidades sem marcação não são registradas.</p>
      </div>

      <label class="campo" style="margin-top: 1rem">
        <span>Observação</span>
        <textarea v-model="base.observacao" rows="2"></textarea>
      </label>
    </form>
    <template #rodape>
      <button class="btn" type="button" @click="emit('fechar')">Cancelar</button>
      <button class="btn btn-primario" form="form-avaliacao" :disabled="salvando || (tipo === 'teorica' && !turma.curriculo)">Lançar avaliação</button>
    </template>
  </JanelaModal>
</template>

<style scoped>
.checklist { list-style: none; padding: 0; margin: 1rem 0; border-top: 1px solid var(--linha); }
.checklist li {
  display: flex; justify-content: space-between; align-items: center; gap: 1rem;
  padding: 0.5rem 0; border-bottom: 1px solid var(--linha);
}
.segmentado button.apto.ativo { background: var(--verde); }
.segmentado button.inapto.ativo { background: var(--vermelho); }
tr.bloqueado td { color: var(--texto-3); }
.motivo { font-size: 0.82rem; }
</style>
