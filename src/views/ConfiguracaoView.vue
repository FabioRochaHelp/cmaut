<script setup>
import { computed, ref, watch } from 'vue'
import { addDoc, collection, db, deleteDoc, doc, updateDoc, writeBatch } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useUiStore } from '@/stores/ui'
import { useGravar } from '@/composables/gravar'
import { FASES_SUGERIDAS, PERFIS } from '@/utils/constantes'
import { resumoCriterios, corEscura } from '@/utils/fases'
import { traduzirErro } from '@/utils/erros'
import { atualizarProgressao, recalcularProgressao } from '@/utils/progressao'
import { vincularEquipe } from '@/utils/usuarios'
import { rotuloUd } from '@/utils/curriculo'
import { loteDividido } from '@/utils/lotes'
import JanelaModal from '@/components/JanelaModal.vue'
import Icone from '@/components/Icone.vue'

const turma = useTurmaStore()
const ui = useUiStore()
const { gravar } = useGravar()

// ---------- Dados da turma ----------
const dados = ref({})
watch(
  () => turma.turma,
  (t) => {
    if (t) dados.value = { nome: t.nome, local: t.local, inicio: t.inicio, fim: t.fim || '', limiteFaltas: t.limiteFaltas ?? 0, status: t.status || 'ativa' }
  },
  { immediate: true }
)
// Plano de segurança padrão: preenche cada novo registro de mergulho
const seguranca = ref({})
watch(
  () => turma.turma,
  (t) => {
    const s = t?.seguranca || {}
    seguranca.value = { hospital: s.hospital || '', camara: s.camara || '', transporte: s.transporte || '', comunicacao: s.comunicacao || 'HT e VTR' }
  },
  { immediate: true }
)
async function salvarSeguranca() {
  const s = Object.fromEntries(Object.entries(seguranca.value).map(([k, v]) => [k, v.trim()]))
  await gravar(() => updateDoc(doc(db, 'turmas', turma.turmaId), { seguranca: s }), { sucesso: 'Plano de segurança salvo.' })
}

async function salvarTurma() {
  await gravar(
    () => updateDoc(doc(db, 'turmas', turma.turmaId), { ...dados.value, limiteFaltas: Number(dados.value.limiteFaltas) || 0 }),
    { sucesso: 'Dados da turma salvos.' }
  )
}

// ---------- Fases ----------
// Exercícios práticos de mergulho do currículo (UD-04 a UD-06 de Equipamento)
const exerciciosCurriculo = computed(() => turma.assuntos.filter((a) => a.pratico && a.materia.id === 'M2'))
const editando = ref(null)
const formFase = ref({})
function abrirFase(f = null) {
  const c = f?.criterios || {}
  formFase.value = {
    nome: f?.nome || '',
    descricao: f?.descricao || '',
    notaMinima: c.notaMinima ?? '',
    habilidades: (c.habilidades || []).join('\n'),
    mergulhosMinimos: c.mergulhosMinimos || 0,
    minutosFundoMinimos: c.minutosFundoMinimos || 0,
    exerciciosObrigatorios: [...(c.exerciciosObrigatorios || [])],
    profundidadeMinima: c.profundidadeMinima || 0
  }
  editando.value = f || { novo: true }
}

async function salvarFase() {
  const f = formFase.value
  const payload = {
    nome: f.nome.trim(),
    descricao: f.descricao.trim(),
    criterios: {
      notaMinima: f.notaMinima === '' || f.notaMinima === null ? null : Number(String(f.notaMinima).replace(',', '.')),
      habilidades: f.habilidades.split('\n').map((h) => h.trim()).filter(Boolean),
      mergulhosMinimos: Number(f.mergulhosMinimos) || 0,
      minutosFundoMinimos: Number(f.minutosFundoMinimos) || 0,
      exerciciosObrigatorios: f.exerciciosObrigatorios,
      profundidadeMinima: Number(String(f.profundidadeMinima).replace(',', '.')) || 0
    }
  }
  const col = collection(db, 'turmas', turma.turmaId, 'fases')
  const ok = await gravar(
    () =>
      editando.value.novo
        ? addDoc(col, { ...payload, ordem: (turma.fases.at(-1)?.ordem || 0) + 1 })
        : updateDoc(doc(col, editando.value.id), payload),
    { sucesso: 'Fase salva. A progressão dos alunos será recalculada.' }
  )
  if (ok) {
    editando.value = null
    atualizarProgressao(turma.turmaId)
  }
}

async function mover(f, direcao) {
  const lista = turma.fases
  const i = lista.findIndex((x) => x.id === f.id)
  const outro = lista[i + direcao]
  if (!outro) return
  const batch = writeBatch(db)
  const col = collection(db, 'turmas', turma.turmaId, 'fases')
  batch.update(doc(col, f.id), { ordem: outro.ordem })
  batch.update(doc(col, outro.id), { ordem: f.ordem })
  if (await gravar(() => batch.commit())) atualizarProgressao(turma.turmaId)
}

async function excluirFase(f) {
  if (!confirm(`Excluir a fase "${f.nome}"? Mergulhos e avaliações lançados nela deixarão de contar para a progressão.`)) return
  const ok = await gravar(() => deleteDoc(doc(db, 'turmas', turma.turmaId, 'fases', f.id)), { sucesso: 'Fase excluída.' })
  if (ok) atualizarProgressao(turma.turmaId)
}

// Troca todas as fases da turma pelas do CEP. Registros lançados nas fases
// antigas deixam de contar para a progressão (a coordenação pode retificar a fase).
async function substituirPorFasesCep() {
  const nomes = FASES_SUGERIDAS.map((f) => f.nome).join(', ')
  if (!confirm(`Apagar as ${turma.fases.length} fases atuais e criar as fases do CEP (${nomes})?\n\nMergulhos e avaliações práticas lançados nas fases atuais deixam de contar para a progressão.`)) return
  // Muitas gravações: dividido para respeitar o limite de leituras das regras por lote
  const batch = loteDividido(db)
  const col = collection(db, 'turmas', turma.turmaId, 'fases')
  turma.fases.forEach((f) => batch.delete(doc(col, f.id)))
  FASES_SUGERIDAS.forEach((f, i) => batch.set(doc(col), { ...f, ordem: i + 1 }))
  if (await gravar(() => batch.commit(), { sucesso: 'Fases do CEP aplicadas. A progressão será recalculada.' })) atualizarProgressao(turma.turmaId)
}

// Recalcula a turma inteira (ex.: se um lançamento foi feito sem que o
// recálculo automático tenha terminado)
const recalculando = ref(false)
async function recalcularTudo() {
  recalculando.value = true
  try {
    await recalcularProgressao(turma.turmaId)
    ui.avisar('Progressão de todos os alunos recalculada.')
  } catch (e) {
    ui.avisar(traduzirErro(e), 'erro')
  } finally {
    recalculando.value = false
  }
}

// ---------- Equipe ----------
async function removerDaEquipe(m) {
  if (!confirm(`Remover ${m.nome} da equipe desta turma?`)) return
  try {
    await vincularEquipe(m, turma.turmaId, true)
    ui.avisar('Removido da equipe.')
  } catch (e) {
    ui.avisar(traduzirErro(e), 'erro')
  }
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Fases e critérios</h1>
        <p>Os critérios definem quando cada aluno conclui uma fase. Alterações recalculam a progressão de toda a turma.</p>
      </div>
    </div>

    <div class="duas-colunas">
      <section class="painel">
        <header>
          <h2>Fases do curso</h2>
          <div class="acoes">
            <button class="btn" :disabled="recalculando" @click="recalcularTudo">
              {{ recalculando ? 'Recalculando…' : 'Recalcular progressão' }}
            </button>
            <button class="btn" @click="substituirPorFasesCep">Usar fases do CEP</button>
            <button class="btn btn-primario" @click="abrirFase()">Adicionar fase</button>
          </div>
        </header>
        <div class="aviso atencao">
          As fases sugeridas são um ponto de partida. Ajuste nomes, habilidades e mínimos ao plano de curso oficial antes de iniciar os lançamentos.
        </div>
        <ol class="fases">
          <li v-for="(f, i) in turma.fases" :key="f.id">
            <span class="marcador num" :style="{ background: f.cor, color: corEscura(f.cor) ? '#fff' : 'var(--abismo)' }">{{ i + 1 }}</span>
            <div class="info">
              <strong>{{ f.nome }}</strong>
              <small>{{ resumoCriterios(f.criterios) }}</small>
              <small v-if="f.criterios?.habilidades?.length" class="habilidades">{{ f.criterios.habilidades.join(', ') }}</small>
            </div>
            <div class="acoes">
              <button class="btn btn-sutil btn-p" :disabled="i === 0" aria-label="Subir" @click="mover(f, -1)"><Icone nome="cima" :tamanho="18" /></button>
              <button class="btn btn-sutil btn-p" :disabled="i === turma.fases.length - 1" aria-label="Descer" @click="mover(f, 1)"><Icone nome="baixo" :tamanho="18" /></button>
              <button class="btn btn-p" @click="abrirFase(f)">Editar</button>
              <button class="btn btn-sutil btn-p" style="color: var(--vermelho)" @click="excluirFase(f)">Excluir</button>
            </div>
          </li>
        </ol>
        <p v-if="!turma.fases.length" class="sutil">Nenhuma fase cadastrada.</p>
      </section>

      <div>
        <section class="painel">
          <h2>Dados da turma</h2>
          <form class="grade-form" style="grid-template-columns: 1fr 1fr" @submit.prevent="salvarTurma">
            <label class="campo inteiro"><span>Nome</span><input v-model="dados.nome" required /></label>
            <label class="campo inteiro"><span>Local</span><input v-model="dados.local" /></label>
            <label class="campo"><span>Início</span><input v-model="dados.inicio" type="date" required /></label>
            <label class="campo"><span>Término</span><input v-model="dados.fim" type="date" /></label>
            <label class="campo"><span>Limite de faltas</span><input v-model="dados.limiteFaltas" type="number" min="0" /></label>
            <label class="campo">
              <span>Situação</span>
              <select v-model="dados.status"><option value="ativa">Ativa</option><option value="encerrada">Encerrada</option></select>
            </label>
            <div class="inteiro"><button class="btn btn-primario">Salvar dados</button></div>
          </form>
        </section>

        <section class="painel">
          <h2>Plano de segurança padrão</h2>
          <p class="sutil" style="font-size: 0.88rem">Preenche automaticamente cada registro de mergulho (CEP, medidas de segurança).</p>
          <form class="grade-form" style="grid-template-columns: 1fr 1fr" @submit.prevent="salvarSeguranca">
            <label class="campo inteiro"><span>Hospital de referência</span><input v-model="seguranca.hospital" /></label>
            <label class="campo inteiro"><span>Local com câmara hiperbárica</span><input v-model="seguranca.camara" /></label>
            <label class="campo"><span>Transporte para socorro</span><input v-model="seguranca.transporte" placeholder="Ex.: UR, VTR" /></label>
            <label class="campo"><span>Comunicação</span><input v-model="seguranca.comunicacao" /></label>
            <div class="inteiro"><button class="btn btn-primario">Salvar plano</button></div>
          </form>
        </section>

        <section class="painel">
          <header>
            <h2>Equipe</h2>
            <RouterLink to="/usuarios" class="btn btn-p">Gerenciar usuários</RouterLink>
          </header>
          <ul class="equipe">
            <li v-for="m in turma.equipe" :key="m.id">
              <div><strong>{{ m.nome }}</strong><small>{{ PERFIS[m.role] }}</small></div>
              <button class="btn btn-sutil btn-p" @click="removerDaEquipe(m)">Remover</button>
            </li>
            <li v-if="!turma.equipe.length" class="sutil">Nenhum instrutor ou monitor vinculado.</li>
          </ul>
        </section>
      </div>
    </div>

    <JanelaModal :aberto="Boolean(editando)" :titulo="editando?.novo ? 'Nova fase' : 'Editar fase'" largura="700px" @fechar="editando = null">
      <form id="form-fase" class="grade-form" @submit.prevent="salvarFase">
        <label class="campo inteiro"><span>Nome <b class="obrig">*</b></span><input v-model="formFase.nome" required /></label>
        <label class="campo inteiro"><span>Descrição</span><textarea v-model="formFase.descricao" rows="2"></textarea></label>
        <label class="campo">
          <span>Nota mínima (teóricas)</span>
          <input v-model="formFase.notaMinima" inputmode="decimal" placeholder="Em branco: sem prova" />
          <small>Cada disciplina precisa atingir a mínima.</small>
        </label>
        <label class="campo">
          <span>Mergulhos validados mínimos</span>
          <input v-model="formFase.mergulhosMinimos" type="number" min="0" />
        </label>
        <label class="campo">
          <span>Tempo de fundo mínimo (min)</span>
          <input v-model="formFase.minutosFundoMinimos" type="number" min="0" />
        </label>
        <label class="campo">
          <span>Profundidade mínima atingida (m)</span>
          <input v-model="formFase.profundidadeMinima" inputmode="decimal" />
          <small>Maior profundidade em mergulho validado. Ex.: 39 para a qualificação.</small>
        </label>
        <fieldset v-if="exerciciosCurriculo.length" class="inteiro exercicios">
          <legend>Exercícios do currículo obrigatórios</legend>
          <small class="sutil">Cada um precisa de ao menos um mergulho validado do aluno registrado com esse exercício.</small>
          <label v-for="a in exerciciosCurriculo" :key="a.id" class="opcao">
            <input v-model="formFase.exerciciosObrigatorios" type="checkbox" :value="a.id" />
            {{ rotuloUd(a.ud) }} – {{ a.nome }}
          </label>
        </fieldset>
        <label class="campo inteiro">
          <span>Habilidades práticas obrigatórias (uma por linha)</span>
          <textarea v-model="formFase.habilidades" rows="7" placeholder="Retirada e recolocação da máscara&#10;Recuperação do regulador"></textarea>
          <small>Cada habilidade precisa de ao menos um "apto" em avaliação prática desta fase.</small>
        </label>
      </form>
      <template #rodape>
        <button class="btn" @click="editando = null">Cancelar</button>
        <button class="btn btn-primario" form="form-fase">Salvar fase</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.fases { list-style: none; margin: 0; padding: 0; }
.fases li { display: flex; gap: 0.9rem; align-items: flex-start; padding: 0.9rem 0; border-top: 1px solid var(--linha); }
.marcador {
  flex: 0 0 2.2rem; height: 2.2rem; border-radius: var(--raio-p);
  display: grid; place-items: center; font-family: var(--fonte-titulo); font-weight: 600; font-size: 1.15rem;
}
.info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.1rem; }
.info small { color: var(--texto-2); }
.habilidades { font-size: 0.8rem; color: var(--texto-3) !important; }
.exercicios { border: 1px solid var(--linha); border-radius: var(--raio-p); padding: 0.6rem 0.9rem; display: flex; flex-direction: column; gap: 0.3rem; }
.equipe { list-style: none; margin: 0; padding: 0; }
.equipe li { display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0; border-top: 1px solid var(--linha); }
.equipe li:first-child { border-top: 0; }
.equipe small { display: block; color: var(--texto-2); }
@media (max-width: 640px) { .fases li { flex-wrap: wrap; } .fases .acoes { width: 100%; justify-content: flex-end; } }
</style>
