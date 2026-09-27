<script setup>
// Registro de uma sessão de mergulho: dados comuns (data, local, fase)
// e uma linha por aluno. Gera um documento de logbook por aluno.
import { computed, ref, watch } from 'vue'
import { collection, db, doc, serverTimestamp } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useGravar } from '@/composables/gravar'
import { useUiStore } from '@/stores/ui'
import { AMBIENTES, MISSAO_KIT_APH } from '@/utils/constantes'
import { hoje, minutosEntre } from '@/utils/datas'
import { nomeAluno, rotuloDocente } from '@/utils/nomes'
import { situacaoAptidao } from '@/utils/aptidao'
import { loteDividido } from '@/utils/lotes'
import { rotuloUd } from '@/utils/curriculo'
import { avisosSeguranca, AMBIENTES_ABERTOS, PROFUNDIDADE_CABO_FUNDO } from '../../calculo/seguranca.js'
import JanelaModal from './JanelaModal.vue'

const props = defineProps({ aberto: Boolean })
const emit = defineEmits(['fechar'])
const turma = useTurmaStore()
const auth = useAuthStore()
const ui = useUiStore()
const { gravar } = useGravar()

const comum = ref({})
const participantes = ref([])
const salvando = ref(false)

const instrutores = computed(() => {
  const lista = turma.instrutores.map((i) => ({ id: i.id, nome: i.nome }))
  if (auth.pode('coordenador') && !lista.some((i) => i.id === auth.uid)) lista.unshift({ id: auth.uid, nome: auth.nome })
  return lista
})

watch(
  () => props.aberto,
  (v) => {
    if (!v) return
    const faseSugerida = sugerirFase()
    const padrao = turma.turma?.seguranca || {}
    comum.value = {
      data: hoje(),
      faseId: faseSugerida,
      local: '',
      ambiente: 'piscina',
      assuntoId: '',
      instrutorIds: auth.pode('instrutor', 'coordenador') ? [auth.uid] : [],
      docenteIds: [],
      externos: '',
      octopus: '',
      noturno: false,
      roupaSeca: false,
      embarcado: false,
      seguranca: {
        // Dupla da missão de segurança; só os que participarem da sessão são gravados
        kitAph: [...(turma.turma?.missoes?.[MISSAO_KIT_APH] || [])],
        botes: '',
        comunicacao: padrao.comunicacao || 'HT e VTR',
        hospital: padrao.hospital || '',
        camara: padrao.camara || '',
        transporte: padrao.transporte || '',
        mares: false,
        caboFundo: false
      },
      visibilidade: '',
      temperatura: '',
      paradaSeguranca: true,
      descompressao: '',
      observacoes: ''
    }
    participantes.value = []
  }
)

function sugerirFase() {
  const contagem = {}
  for (const a of turma.alunosAtivos) {
    const f = a.resumoProgressao?.faseAtual
    if (f) contagem[f] = (contagem[f] || 0) + 1
  }
  const [maisComum] = Object.entries(contagem).sort((a, b) => b[1] - a[1])
  return maisComum?.[0] || turma.fases[0]?.id || ''
}

const alunos = computed(() =>
  [...turma.alunosAtivos]
    .sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999))
    .map((a) => ({ ...a, apt: situacaoAptidao(turma.aptidoes[a.id]) }))
)
const selecionados = computed(() => new Set(participantes.value.map((p) => p.alunoId)))

function alternar(a) {
  if (!a.apt.ok) return
  if (selecionados.value.has(a.id)) {
    participantes.value = participantes.value.filter((p) => p.alunoId !== a.id)
    return
  }
  const base = participantes.value[0]
  participantes.value.push({
    alunoId: a.id,
    duplaId: '',
    entrada: base?.entrada || '',
    saida: base?.saida || '',
    profundidadeMax: base?.profundidadeMax ?? '',
    tempoFundo: base?.tempoFundo ?? '',
    cilindro: '',
    pressaoInicial: base?.pressaoInicial ?? '',
    pressaoFinal: ''
  })
}

function nomeDe(id) {
  return nomeAluno(turma.aluno(id))
}

function aoMudarHorario(p) {
  const m = minutosEntre(p.entrada, p.saida)
  if (m && m > 0 && m <= 300) p.tempoFundo = m
}

function replicar() {
  const [primeiro, ...resto] = participantes.value
  if (!primeiro) return
  for (const p of resto) {
    p.entrada = primeiro.entrada
    p.saida = primeiro.saida
    p.profundidadeMax = primeiro.profundidadeMax
    p.tempoFundo = primeiro.tempoFundo
    p.pressaoInicial = primeiro.pressaoInicial
  }
}

function formarDuplas() {
  const ids = participantes.value.map((p) => p.alunoId)
  for (let i = 0; i < ids.length; i += 2) {
    const a = participantes.value[i]
    const b = participantes.value[i + 1]
    if (a && b) {
      a.duplaId = b.alunoId
      b.duplaId = a.alunoId
    }
  }
}

// ---------- Equipe e segurança (CEP) ----------
// Instrutores com conta (equipe da turma), docentes cadastrados sem conta e
// externos digitados, separados por vírgula
const instrutoresSessao = computed(() => [
  ...instrutores.value.filter((i) => comum.value.instrutorIds?.includes(i.id)),
  ...turma.docentes.filter((d) => comum.value.docenteIds?.includes(d.id)).map((d) => ({ id: null, nome: rotuloDocente(d) })),
  ...String(comum.value.externos || '')
    .split(',')
    .map((nome) => nome.trim())
    .filter(Boolean)
    .map((nome) => ({ id: null, nome }))
])
function alternarInstrutor(id) {
  const ids = comum.value.instrutorIds
  comum.value.instrutorIds = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}
function alternarDocente(id) {
  const ids = comum.value.docenteIds
  comum.value.docenteIds = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}
function alternarKit(alunoId) {
  const k = comum.value.seguranca.kitAph
  comum.value.seguranca.kitAph = k.includes(alunoId) ? k.filter((x) => x !== alunoId) : [...k, alunoId]
}

const assuntosPraticos = computed(() => turma.assuntos.filter((a) => a.pratico && a.materia.id === 'M2'))
const ambienteAberto = computed(() => AMBIENTES_ABERTOS.includes(comum.value.ambiente))
const profundidadeSessao = computed(() => Math.max(0, ...participantes.value.map((p) => Number(p.profundidadeMax) || 0)))

function contarDuplas() {
  const vistos = new Set()
  let duplas = 0
  let semDupla = 0
  for (const p of participantes.value) {
    if (vistos.has(p.alunoId)) continue
    vistos.add(p.alunoId)
    if (p.duplaId && selecionados.value.has(p.duplaId)) vistos.add(p.duplaId)
    else semDupla++
    duplas++
  }
  return { duplas, semDupla }
}

const avisos = computed(() => {
  const { duplas, semDupla } = contarDuplas()
  return avisosSeguranca({
    instrutores: instrutoresSessao.value,
    octopus: comum.value.octopus,
    assuntoId: comum.value.assuntoId,
    ambiente: comum.value.ambiente,
    profundidadeMax: profundidadeSessao.value,
    alunos: participantes.value.length,
    duplas,
    alunosSemDupla: semDupla,
    seguranca: comum.value.seguranca
  })
})

// Duplas pelas cangas da turma (quem não tiver o par na sessão fica sem dupla)
const temCangas = computed(() => Boolean(turma.turma?.cangas?.length))
function duplasPelasCangas() {
  const par = {}
  for (const c of turma.turma?.cangas || []) {
    const [a, b] = c.alunos || []
    if (a && b) {
      par[a] = b
      par[b] = a
    }
  }
  for (const p of participantes.value) p.duplaId = selecionados.value.has(par[p.alunoId]) ? par[p.alunoId] : ''
}

const numOuNulo = (v) => (v === '' || v === null || v === undefined ? null : Number(v))

function validar() {
  if (!participantes.value.length) return 'Selecione ao menos um aluno.'
  for (const p of participantes.value) {
    const nome = nomeDe(p.alunoId)
    const prof = Number(p.profundidadeMax)
    const tempo = Number(p.tempoFundo)
    if (p.profundidadeMax === '' || !Number.isFinite(prof) || prof < 0 || prof > 60) return `Informe a profundidade máxima de ${nome} (0 a 60 m).`
    if (p.tempoFundo === '' || !Number.isFinite(tempo) || tempo <= 0 || tempo > 300) return `Informe o tempo de fundo de ${nome} (1 a 300 min).`
  }
  return null
}

async function salvar() {
  const erro = validar()
  if (erro) {
    ui.avisar(erro, 'erro')
    return
  }
  // Só aviso: a sessão fora do padrão é registrada com os avisos gravados
  if (avisos.value.length && !confirm(`Há ${avisos.value.length} medida(s) de segurança do CEP não atendida(s). Registrar mesmo assim?`)) return
  salvando.value = true
  const c = comum.value
  const equipe = instrutoresSessao.value
  const seg = c.seguranca
  const seguranca = {
    kitAph: seg.kitAph.filter((id) => selecionados.value.has(id)),
    kitAphNomes: seg.kitAph.filter((id) => selecionados.value.has(id)).map(nomeDe),
    botes: numOuNulo(seg.botes),
    comunicacao: seg.comunicacao.trim(),
    hospital: seg.hospital.trim(),
    camara: seg.camara.trim(),
    transporte: seg.transporte.trim(),
    mares: Boolean(seg.mares),
    caboFundo: Boolean(seg.caboFundo)
  }
  const avisosGravados = avisos.value.map((a) => a.texto)
  const sessaoId = crypto.randomUUID()
  const batch = loteDividido(db)
  for (const p of participantes.value) {
    batch.set(doc(collection(db, 'turmas', turma.turmaId, 'mergulhos')), {
      sessaoId,
      alunoId: p.alunoId,
      alunoNome: nomeDe(p.alunoId),
      duplaId: p.duplaId || null,
      duplaNome: p.duplaId ? nomeDe(p.duplaId) : null,
      faseId: c.faseId,
      data: c.data,
      local: c.local.trim(),
      ambiente: c.ambiente,
      instrutores: equipe,
      // Compatibilidade com as telas que mostram um único instrutor
      instrutorId: equipe.find((i) => i.id)?.id || null,
      instrutorNome: equipe.map((i) => i.nome).join(', ') || null,
      instrutorOctopus: c.octopus || null,
      assuntoId: c.assuntoId || null,
      noturno: Boolean(c.noturno),
      roupaSeca: Boolean(c.roupaSeca),
      embarcado: Boolean(c.embarcado),
      seguranca,
      avisosSeguranca: avisosGravados,
      entrada: p.entrada,
      saida: p.saida,
      profundidadeMax: Number(p.profundidadeMax),
      tempoFundo: Number(p.tempoFundo),
      cilindro: p.cilindro.trim(),
      pressaoInicial: numOuNulo(p.pressaoInicial),
      pressaoFinal: numOuNulo(p.pressaoFinal),
      visibilidade: numOuNulo(c.visibilidade),
      temperatura: numOuNulo(c.temperatura),
      paradaSeguranca: Boolean(c.paradaSeguranca),
      descompressao: c.descompressao.trim(),
      observacoes: c.observacoes.trim(),
      status: 'pendente',
      criadoPor: auth.uid,
      criadoPorNome: auth.nome,
      criadoEm: serverTimestamp()
    })
  }
  const qtd = participantes.value.length
  const ok = await gravar(() => batch.commit(), {
    sucesso: `${qtd} mergulho${qtd > 1 ? 's registrados' : ' registrado'}. Aguardando validação do instrutor.`
  })
  salvando.value = false
  if (ok) emit('fechar')
}
</script>

<template>
  <JanelaModal :aberto="aberto" titulo="Registrar mergulho" largura="1080px" @fechar="emit('fechar')">
    <form id="form-mergulho" @submit.prevent="salvar">
      <fieldset>
        <legend>Dados da sessão</legend>
        <div class="grade-form">
          <label class="campo">
            <span>Data <b class="obrig">*</b></span>
            <input v-model="comum.data" type="date" required />
          </label>
          <label class="campo">
            <span>Fase <b class="obrig">*</b></span>
            <select v-model="comum.faseId" required>
              <option v-for="f in turma.fases" :key="f.id" :value="f.id">{{ f.nome }}</option>
            </select>
          </label>
          <label class="campo">
            <span>Ambiente</span>
            <select v-model="comum.ambiente">
              <option v-for="(r, k) in AMBIENTES" :key="k" :value="k">{{ r }}</option>
            </select>
          </label>
          <label class="campo">
            <span>Local <b class="obrig">*</b></span>
            <input v-model="comum.local" required placeholder="Ex.: Represa Laranja Doce" />
          </label>
          <label v-if="assuntosPraticos.length" class="campo">
            <span>Exercício do currículo</span>
            <select v-model="comum.assuntoId">
              <option value="">Não vinculado</option>
              <option v-for="a in assuntosPraticos" :key="a.id" :value="a.id">{{ rotuloUd(a.ud) }} – {{ a.nome }}</option>
            </select>
          </label>
          <label class="campo">
            <span>Visibilidade (m)</span>
            <input v-model="comum.visibilidade" type="number" step="0.1" min="0" inputmode="decimal" />
          </label>
          <label class="campo">
            <span>Temperatura da água (°C)</span>
            <input v-model="comum.temperatura" type="number" step="0.1" inputmode="decimal" />
          </label>
          <label class="campo">
            <span>Descompressão</span>
            <input v-model="comum.descompressao" placeholder="Sem parada obrigatória" />
          </label>
          <label class="opcao">
            <input v-model="comum.paradaSeguranca" type="checkbox" />
            Parada de segurança realizada
          </label>
          <label class="opcao"><input v-model="comum.noturno" type="checkbox" /> Mergulho noturno</label>
          <label class="opcao"><input v-model="comum.roupaSeca" type="checkbox" /> Roupa seca</label>
          <label class="opcao"><input v-model="comum.embarcado" type="checkbox" /> Embarcado</label>
          <label class="campo inteiro">
            <span>Observações</span>
            <textarea v-model="comum.observacoes" rows="2"></textarea>
          </label>
        </div>
      </fieldset>

      <fieldset style="margin-top: 1rem">
        <legend>Alunos ({{ participantes.length }})</legend>
        <p class="sutil" style="font-size: 0.88rem">
          Alunos com aptidão médica vencida ou sem registro não podem mergulhar e aparecem desabilitados.
        </p>
        <div class="chips">
          <button
            v-for="a in alunos"
            :key="a.id"
            type="button"
            class="chip"
            :class="{ marcado: selecionados.has(a.id) }"
            :disabled="!a.apt.ok"
            :title="a.apt.texto"
            @click="alternar(a)"
          >
            <span class="num">{{ a.numero }}</span> {{ nomeAluno(a) }}
            <small v-if="!a.apt.ok">{{ a.apt.curto }}</small>
          </button>
        </div>

        <template v-if="participantes.length">
          <div class="acoes" style="margin: 1rem 0 0.5rem">
            <button type="button" class="btn btn-p" :disabled="participantes.length < 2" @click="replicar">
              Copiar horários e profundidade do primeiro para todos
            </button>
            <button type="button" class="btn btn-p" :disabled="participantes.length < 2" @click="formarDuplas">
              Formar duplas pela ordem
            </button>
            <button v-if="temCangas" type="button" class="btn btn-p" :disabled="participantes.length < 2" @click="duplasPelasCangas">
              Formar duplas pelas cangas
            </button>
          </div>
          <div class="rolagem">
            <table class="tabela linhas">
              <thead>
                <tr>
                  <th>Aluno</th>
                  <th>Dupla</th>
                  <th>Entrada</th>
                  <th>Saída</th>
                  <th>Prof. máx. (m) *</th>
                  <th>Fundo (min) *</th>
                  <th>Cilindro</th>
                  <th>Pressão inicial (bar)</th>
                  <th>Pressão final (bar)</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in participantes" :key="p.alunoId">
                  <td><strong>{{ nomeDe(p.alunoId) }}</strong></td>
                  <td>
                    <select v-model="p.duplaId">
                      <option value="">—</option>
                      <option v-for="o in participantes.filter((x) => x.alunoId !== p.alunoId)" :key="o.alunoId" :value="o.alunoId">
                        {{ nomeDe(o.alunoId) }}
                      </option>
                    </select>
                  </td>
                  <td><input v-model="p.entrada" type="time" @change="aoMudarHorario(p)" /></td>
                  <td><input v-model="p.saida" type="time" @change="aoMudarHorario(p)" /></td>
                  <td><input v-model="p.profundidadeMax" type="number" step="0.1" min="0" max="60" inputmode="decimal" required /></td>
                  <td><input v-model="p.tempoFundo" type="number" min="1" max="300" inputmode="numeric" required /></td>
                  <td><input v-model="p.cilindro" placeholder="Nº" /></td>
                  <td><input v-model="p.pressaoInicial" type="number" min="0" inputmode="numeric" /></td>
                  <td><input v-model="p.pressaoFinal" type="number" min="0" inputmode="numeric" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </fieldset>

      <fieldset style="margin-top: 1rem">
        <legend>Equipe e plano de segurança</legend>
        <div class="grade-form">
          <div class="campo inteiro">
            <span>Instrutores na sessão</span>
            <div class="chips">
              <button
                v-for="i in instrutores"
                :key="i.id"
                type="button"
                class="chip"
                :class="{ marcado: comum.instrutorIds?.includes(i.id) }"
                @click="alternarInstrutor(i.id)"
              >
                {{ i.nome }}
              </button>
              <button
                v-for="d in turma.docentes"
                :key="d.id"
                type="button"
                class="chip"
                :class="{ marcado: comum.docenteIds?.includes(d.id) }"
                :title="d.opm"
                @click="alternarDocente(d.id)"
              >
                {{ rotuloDocente(d) }}
              </button>
            </div>
          </div>
          <label class="campo inteiro">
            <span>Outros instrutores (não cadastrados)</span>
            <input v-model="comum.externos" placeholder="Separe por vírgula. Ex.: Sgt Azevedo, Cb Mascarenhas" />
          </label>
          <label class="campo">
            <span>Acompanha submerso com octopus</span>
            <select v-model="comum.octopus">
              <option value="">Selecione</option>
              <option v-for="i in instrutoresSessao" :key="i.nome" :value="i.nome">{{ i.nome }}</option>
            </select>
          </label>
          <label class="campo">
            <span>Comunicação</span>
            <input v-model="comum.seguranca.comunicacao" placeholder="HT e VTR" />
          </label>
          <label class="campo">
            <span>Hospital de referência</span>
            <input v-model="comum.seguranca.hospital" />
          </label>
          <template v-if="ambienteAberto">
            <label class="campo">
              <span>Câmara hiperbárica</span>
              <input v-model="comum.seguranca.camara" placeholder="Local com câmara hiperbárica" />
            </label>
            <label class="campo">
              <span>Transporte para socorro</span>
              <input v-model="comum.seguranca.transporte" placeholder="Ex.: UR, VTR" />
            </label>
            <label class="campo">
              <span>Embarcações de apoio</span>
              <input v-model="comum.seguranca.botes" type="number" min="0" inputmode="numeric" />
              <small>1 a cada 5 alunos.</small>
            </label>
            <label v-if="comum.ambiente === 'mar'" class="opcao">
              <input v-model="comum.seguranca.mares" type="checkbox" /> Tábua das marés consultada
            </label>
          </template>
          <label v-if="profundidadeSessao > PROFUNDIDADE_CABO_FUNDO" class="opcao inteiro">
            <input v-model="comum.seguranca.caboFundo" type="checkbox" />
            Duplas descem pelo cabo de fundo com instrutor, todos ancorados ao cabo-guia com mosquetões
          </label>
          <div v-if="participantes.length" class="campo inteiro">
            <span>Dupla responsável pelo kit de primeiros socorros (bolsa, prancha longa, maleta de O₂)</span>
            <div class="chips">
              <button
                v-for="p in participantes"
                :key="p.alunoId"
                type="button"
                class="chip"
                :class="{ marcado: comum.seguranca.kitAph.includes(p.alunoId) }"
                @click="alternarKit(p.alunoId)"
              >
                {{ nomeDe(p.alunoId) }}
              </button>
            </div>
          </div>
        </div>

        <div v-if="avisos.length" class="aviso atencao avisos" role="status">
          <strong>Medidas de segurança do CEP não atendidas</strong>
          <ul>
            <li v-for="a in avisos" :key="a.codigo">{{ a.texto }}</li>
          </ul>
          <small>O registro é permitido; os avisos ficam gravados no mergulho.</small>
        </div>
        <p v-else class="aviso ok-seg">Medidas de segurança do CEP atendidas.</p>
      </fieldset>
    </form>
    <template #rodape>
      <button class="btn" type="button" @click="emit('fechar')">Cancelar</button>
      <button class="btn btn-primario" form="form-mergulho" :disabled="salvando || !participantes.length">
        Registrar {{ participantes.length || '' }} mergulho{{ participantes.length > 1 ? 's' : '' }}
      </button>
    </template>
  </JanelaModal>
</template>

<style scoped>
.chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.chip {
  appearance: none; border: 1px solid var(--linha-forte); background: var(--superficie);
  border-radius: 999px; padding: 0.4rem 0.8rem; min-height: 2.4rem;
  font: 500 0.9rem var(--fonte); color: var(--texto); cursor: pointer;
}
.chip .num { color: var(--texto-3); font-weight: 600; }
.chip.marcado { background: var(--abismo); border-color: var(--abismo); color: #fff; }
.chip.marcado .num { color: #9fd3e3; }
.chip:disabled { cursor: not-allowed; background: var(--vermelho-fundo); border-color: #e6a3ae; color: var(--vermelho); }
.chip small { margin-left: 0.3rem; }
.linhas input, .linhas select { min-width: 5.5rem; }
.linhas td { padding: 0.4rem; }
.avisos { margin-top: 1rem; }
.avisos ul { margin: 0.4rem 0; padding-left: 1.2rem; }
.ok-seg { margin-top: 1rem; background: var(--verde-fundo); color: var(--verde); }
</style>
