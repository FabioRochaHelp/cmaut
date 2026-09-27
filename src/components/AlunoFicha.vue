<script setup>
import { computed, ref } from 'vue'
import { collection, db, deleteField, doc, query, serverTimestamp, updateDoc, where } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { nomeAluno } from '@/utils/nomes'
import { atualizarProgressao } from '@/utils/progressao'
import { fmtData, fmtMinutos, fmtTs, hoje } from '@/utils/datas'
import { AMBIENTES, GRAVIDADES, STATUS_FASE } from '@/utils/constantes'
import { resumoCriterios } from '@/utils/fases'
import { SITUACOES_NOTA, fmtNota } from '@/utils/notas'
import { situacaoFrequencia } from '../../calculo/progressao.js'
import TanqueFase from './TanqueFase.vue'
import SeloAptidao from './SeloAptidao.vue'
import JanelaModal from './JanelaModal.vue'
import AlunoFormulario from './AlunoFormulario.vue'
import Icone from './Icone.vue'

const props = defineProps({
  alunoId: { type: String, required: true },
  somenteLeitura: Boolean
})

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()

const aluno = computed(() => turma.aluno(props.alunoId))
const resumo = computed(() => aluno.value?.resumoProgressao || null)
const ehCoord = computed(() => !props.somenteLeitura && auth.pode('coordenador'))
const ehStaff = computed(() => auth.pode('coordenador', 'instrutor', 'monitor', 'comando'))
const freq = computed(() => situacaoFrequencia(resumo.value?.frequencia, turma.curriculo?.cargaTotal))

const colecao = (nome) =>
  turma.turmaId ? query(collection(db, 'turmas', turma.turmaId, nome), where('alunoId', '==', props.alunoId)) : null

const { itens: mergulhosBrutos } = useColecao(() => colecao('mergulhos'))
const { itens: avaliacoesBrutas } = useColecao(() => colecao('avaliacoes'))
const { itens: ocorrenciasBrutas } = useColecao(() => (ehStaff.value ? colecao('ocorrencias') : null))

const porData = (a, b) => (b.data || '').localeCompare(a.data || '') || (b.entrada || '').localeCompare(a.entrada || '')
const mergulhos = computed(() => [...mergulhosBrutos.value].sort(porData))
const avaliacoes = computed(() => [...avaliacoesBrutas.value].sort(porData))
const ocorrencias = computed(() => [...ocorrenciasBrutas.value].sort(porData))

// ---------- Ações da coordenação ----------
const editando = ref(false)
const liberando = ref(false)
const desligando = ref(false)
const liberacao = ref({ faseId: '', motivo: '' })
const desligamento = ref({ motivo: '', data: hoje() })

const alunoRef = () => doc(db, 'turmas', turma.turmaId, 'alunos', props.alunoId)

function abrirLiberacao(faseId = '') {
  liberacao.value = { faseId, motivo: '' }
  liberando.value = true
}

async function liberarFase() {
  const { faseId, motivo } = liberacao.value
  const ok = await gravar(
    () =>
      updateDoc(alunoRef(), {
        [`liberacoes.${faseId}`]: { motivo: motivo.trim(), por: auth.uid, porNome: auth.nome, em: serverTimestamp() }
      }),
    { sucesso: 'Fase liberada.' }
  )
  if (ok) {
    liberando.value = false
    atualizarProgressao(turma.turmaId, [props.alunoId])
  }
}

async function removerLiberacao(faseId) {
  if (!confirm('Remover a liberação por exceção desta fase?')) return
  const ok = await gravar(() => updateDoc(alunoRef(), { [`liberacoes.${faseId}`]: deleteField() }), { sucesso: 'Liberação removida.' })
  if (ok) atualizarProgressao(turma.turmaId, [props.alunoId])
}

async function desligar() {
  const ok = await gravar(
    () =>
      updateDoc(alunoRef(), {
        situacao: 'desligado',
        desligamento: { motivo: desligamento.value.motivo.trim(), data: desligamento.value.data, por: auth.uid, porNome: auth.nome }
      }),
    { sucesso: 'Desligamento registrado.' }
  )
  if (ok) desligando.value = false
}

async function reativar() {
  if (!confirm('Reativar este aluno no curso?')) return
  await gravar(() => updateDoc(alunoRef(), { situacao: 'ativo', desligamento: deleteField() }), { sucesso: 'Aluno reativado.' })
}

function resultadoAvaliacao(a) {
  if (a.tipo === 'teorica') return fmtNota(a.nota)
  const itens = a.itens || []
  const aptos = itens.filter((i) => i.resultado === 'apto').length
  return `${aptos} de ${itens.length} apto${itens.length > 1 ? 's' : ''}`
}

const imprimir = () => window.print()
const faseNome = (id) => turma.fase(id)?.nome || '—'
const origemAvaliacao = (a) => (a.materiaId ? turma.materia(a.materiaId)?.nome || a.materiaId : faseNome(a.faseId))
const notaMateria = (id) => resumo.value?.notas?.materias?.[id] || null
</script>

<template>
  <div v-if="!aluno" class="painel vazio">
    <strong>Aluno não encontrado</strong>
    <span>Verifique se a turma selecionada é a correta.</span>
  </div>

  <div v-else class="ficha">
    <header class="cabecalho-pagina">
      <div>
        <p class="identidade num">
          <span v-if="aluno.numero">Aluno nº {{ aluno.numero }}</span>
          <span>RE {{ aluno.re }}</span>
          <span v-if="aluno.opm">{{ aluno.opm }}</span>
        </p>
        <h1>{{ nomeAluno(aluno) }}</h1>
        <p>{{ aluno.nome }}</p>
        <div class="acoes" style="margin-top: 0.6rem">
          <span v-if="aluno.situacao === 'desligado'" class="selo bloqueio">
            Desligado em {{ fmtData(aluno.desligamento?.data) }}
          </span>
          <SeloAptidao :aptidao="turma.aptidoes[aluno.id]" />
          <span v-if="resumo?.concluido" class="selo ok">Curso concluído</span>
        </div>
      </div>
      <div class="acoes nao-imprimir">
        <button class="btn" @click="imprimir"><Icone nome="imprimir" :tamanho="18" /> Imprimir ficha</button>
        <template v-if="ehCoord">
          <button class="btn" @click="editando = true">Editar dados</button>
          <button class="btn" @click="abrirLiberacao()">Liberar fase</button>
          <button v-if="aluno.situacao !== 'desligado'" class="btn btn-perigo" @click="desligando = true">Desligar</button>
          <button v-else class="btn" @click="reativar">Reativar</button>
        </template>
      </div>
    </header>

    <div v-if="aluno.situacao === 'desligado'" class="aviso bloqueio">
      <p><strong>Motivo do desligamento:</strong> {{ aluno.desligamento?.motivo || '—' }}</p>
      <p class="sutil">Registrado por {{ aluno.desligamento?.porNome || '—' }}.</p>
    </div>

    <dl class="totais">
      <div><dt>Mergulhos validados</dt><dd class="num">{{ resumo?.totais?.mergulhos ?? 0 }}</dd></div>
      <div><dt>Tempo de fundo</dt><dd class="num">{{ fmtMinutos(resumo?.totais?.minutosFundo) }}</dd></div>
      <div><dt>Profundidade máxima</dt><dd class="num">{{ (resumo?.totais?.profundidadeMax ?? 0).toLocaleString('pt-BR') }} m</dd></div>
      <template v-if="turma.curriculo">
        <div><dt>Presença (h-a)</dt><dd class="num">{{ resumo?.frequencia?.horasPresentes ?? 0 }}</dd></div>
        <div>
          <dt>Ausência (h-a)</dt>
          <dd class="num" :class="{ critico: freq.excedeu, atencao: !freq.excedeu && freq.atencao }">
            {{ freq.ausencia }}<small> de {{ freq.limite }} permitidas</small>
          </dd>
        </div>
      </template>
      <template v-else>
        <div><dt>Presenças</dt><dd class="num">{{ resumo?.frequencia?.presencas ?? 0 }}</dd></div>
        <div>
          <dt>Faltas</dt>
          <dd class="num">
            {{ resumo?.frequencia?.faltas ?? 0 }}<small v-if="turma.turma?.limiteFaltas"> de {{ turma.turma.limiteFaltas }}</small>
          </dd>
        </div>
        <div><dt>Faltas justificadas</dt><dd class="num">{{ resumo?.frequencia?.justificadas ?? 0 }}</dd></div>
      </template>
    </dl>

    <section v-if="turma.curriculo" class="painel sem-padding">
      <header>
        <h2>Notas por matéria</h2>
        <small v-if="resumo?.notas?.mediaGeral !== null && resumo?.notas?.mediaGeral !== undefined">
          Média geral <strong class="num">{{ fmtNota(resumo.notas.mediaGeral) }}</strong>
        </small>
      </header>
      <div class="rolagem">
        <table class="tabela">
          <thead>
            <tr>
              <th>Matéria</th><th class="direita">VC</th><th class="direita">VE</th><th class="direita">Média</th>
              <th class="direita">VF</th><th class="direita">Nota final</th><th>Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in turma.materias" :key="m.id">
              <td>{{ m.numero }}. {{ m.nome }}</td>
              <td class="direita num">{{ fmtNota(notaMateria(m.id)?.vc) }}</td>
              <td class="direita num">{{ fmtNota(notaMateria(m.id)?.ve) }}</td>
              <td class="direita num">{{ fmtNota(notaMateria(m.id)?.media) }}</td>
              <td class="direita num">{{ fmtNota(notaMateria(m.id)?.vf) }}</td>
              <td class="direita num"><strong>{{ fmtNota(notaMateria(m.id)?.notaFinal) }}</strong></td>
              <td>
                <span class="selo" :class="SITUACOES_NOTA[notaMateria(m.id)?.situacao || 'sem_nota'].classe">
                  {{ SITUACOES_NOTA[notaMateria(m.id)?.situacao || 'sem_nota'].texto }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="painel">
      <h2>Progressão por fase</h2>
      <p v-if="!turma.fases.length" class="sutil">As fases do curso ainda não foram configuradas.</p>
      <ol class="fases">
        <li v-for="f in turma.fases" :key="f.id">
          <div class="fase-topo">
            <div>
              <h3>{{ f.nome }}</h3>
              <small>{{ resumoCriterios(f.criterios) }}</small>
            </div>
            <TanqueFase :resumo="resumo?.fases?.[f.id]" :cor="f.cor" grande class="tanque-ficha" />
          </div>

          <template v-if="resumo?.fases?.[f.id]">
            <div class="fase-detalhes">
              <div v-if="resumo.fases[f.id].mergulhosMinimos">
                <span class="sutil">Mergulhos</span>
                <strong class="num">{{ resumo.fases[f.id].mergulhos }} / {{ resumo.fases[f.id].mergulhosMinimos }}</strong>
              </div>
              <div v-if="resumo.fases[f.id].minutosFundoMinimos">
                <span class="sutil">Tempo de fundo</span>
                <strong class="num">{{ resumo.fases[f.id].minutosFundo }} / {{ resumo.fases[f.id].minutosFundoMinimos }} min</strong>
              </div>
              <div v-if="resumo.fases[f.id].disciplinas?.length">
                <span class="sutil">Teóricas (melhor nota)</span>
                <strong>
                  <span v-for="d in resumo.fases[f.id].disciplinas" :key="d.titulo" class="disciplina" :class="{ abaixo: resumo.fases[f.id].disciplinasAbaixo.includes(d.titulo) }">
                    {{ d.titulo }}: {{ d.nota.toLocaleString('pt-BR') }}
                  </span>
                </strong>
              </div>
              <div v-if="resumo.fases[f.id].exerciciosExigidos">
                <span class="sutil">Exercícios do currículo</span>
                <strong class="num">
                  {{ resumo.fases[f.id].exerciciosExigidos - resumo.fases[f.id].exerciciosPendentes.length }} / {{ resumo.fases[f.id].exerciciosExigidos }}
                </strong>
              </div>
              <div v-if="resumo.fases[f.id].profundidadeMinima">
                <span class="sutil">Profundidade</span>
                <strong class="num">
                  {{ (resumo.fases[f.id].profundidadeAtingida || 0).toLocaleString('pt-BR') }} / {{ resumo.fases[f.id].profundidadeMinima.toLocaleString('pt-BR') }} m
                </strong>
              </div>
              <div v-if="resumo.fases[f.id].habilidadesExigidas">
                <span class="sutil">Habilidades</span>
                <strong class="num">{{ resumo.fases[f.id].habilidadesConcluidas }} / {{ resumo.fases[f.id].habilidadesExigidas }} com apto</strong>
              </div>
            </div>
            <p v-if="resumo.fases[f.id].habilidadesPendentes?.length && resumo.fases[f.id].status !== 'bloqueada'" class="pendentes">
              Pendentes: {{ resumo.fases[f.id].habilidadesPendentes.join(', ') }}
            </p>
            <p v-if="resumo.fases[f.id].exerciciosPendentes?.length && resumo.fases[f.id].status !== 'bloqueada'" class="pendentes">
              Exercícios pendentes: {{ resumo.fases[f.id].exerciciosPendentes.map((e) => turma.assunto(e)?.nome || e).join('; ') }}
            </p>
            <p v-if="resumo.fases[f.id].semCriterios && resumo.fases[f.id].status === 'em_andamento'" class="pendentes">
              Fase sem critérios automáticos: é concluída por liberação da coordenação.
            </p>
          </template>

          <div v-if="aluno.liberacoes?.[f.id]" class="aviso atencao liberacao">
            <p>
              <strong>Liberada por exceção</strong> por {{ aluno.liberacoes[f.id].porNome }}
              em {{ fmtTs(aluno.liberacoes[f.id].em) }}: {{ aluno.liberacoes[f.id].motivo }}
            </p>
            <button v-if="ehCoord" class="btn btn-sutil btn-p nao-imprimir" @click="removerLiberacao(f.id)">Remover liberação</button>
          </div>
        </li>
      </ol>
    </section>

    <section class="painel sem-padding">
      <header><h2>Logbook</h2><small>{{ mergulhos.length }} registro{{ mergulhos.length === 1 ? '' : 's' }}</small></header>
      <p v-if="!mergulhos.length" class="vazio">Nenhum mergulho registrado.</p>
      <div v-else class="rolagem">
        <table class="tabela">
          <thead>
            <tr>
              <th>Data</th><th>Fase</th><th>Local</th><th class="direita">Prof. máx.</th>
              <th class="direita">Fundo</th><th>Dupla</th><th>Instrutor</th><th>Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in mergulhos" :key="m.id">
              <td class="num">{{ fmtData(m.data) }}<div class="sutil">{{ m.entrada }}–{{ m.saida }}</div></td>
              <td>{{ faseNome(m.faseId) }}</td>
              <td>{{ m.local }}<div class="sutil">{{ AMBIENTES[m.ambiente] }}</div></td>
              <td class="direita num">{{ m.profundidadeMax?.toLocaleString('pt-BR') }} m</td>
              <td class="direita num">{{ m.tempoFundo }} min</td>
              <td>{{ m.duplaNome || '—' }}</td>
              <td>{{ m.instrutorNome || '—' }}</td>
              <td>
                <span class="selo" :class="m.status === 'validado' ? 'ok' : 'atencao'">{{ m.status === 'validado' ? 'Validado' : 'Pendente' }}</span>
                <span v-if="m.retificado" class="selo info" title="Registro retificado após validação">Retificado</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="painel sem-padding">
      <header><h2>Avaliações</h2><small>{{ avaliacoes.length }} lançamento{{ avaliacoes.length === 1 ? '' : 's' }}</small></header>
      <p v-if="!avaliacoes.length" class="vazio">Nenhuma avaliação lançada.</p>
      <div v-else class="rolagem">
        <table class="tabela">
          <thead>
            <tr><th>Data</th><th>Matéria / fase</th><th>Avaliação</th><th>Tentativa</th><th>Resultado</th><th>Avaliador</th></tr>
          </thead>
          <tbody>
            <tr v-for="a in avaliacoes" :key="a.id">
              <td class="num">{{ fmtData(a.data) }}</td>
              <td>{{ origemAvaliacao(a) }}</td>
              <td>
                {{ a.titulo }}
                <div class="sutil">{{ a.tipo === 'pratica' ? 'Prática' : a.verificacao || 'Nota' }}</div>
                <div v-if="a.tipo === 'pratica'" class="itens">
                  <span v-for="i in a.itens" :key="i.habilidade" class="selo" :class="i.resultado === 'apto' ? 'ok' : 'bloqueio'">{{ i.habilidade }}</span>
                </div>
              </td>
              <td class="num">{{ a.tipo === 'pratica' || !a.verificacao ? `${a.tentativa || 1}ª` : '—' }}</td>
              <td class="num"><strong>{{ resultadoAvaliacao(a) }}</strong></td>
              <td>{{ a.lancadoPorNome }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="ehStaff" class="painel sem-padding">
      <header><h2>Ocorrências</h2></header>
      <p v-if="!ocorrencias.length" class="vazio">Nenhuma ocorrência registrada.</p>
      <div v-else class="rolagem">
        <table class="tabela">
          <thead><tr><th>Data</th><th>Tipo</th><th>Gravidade</th><th>Descrição</th><th>Situação</th></tr></thead>
          <tbody>
            <tr v-for="o in ocorrencias" :key="o.id">
              <td class="num">{{ fmtData(o.data) }}</td>
              <td>{{ o.tipo }}</td>
              <td><span class="selo" :class="{ grave: 'bloqueio', moderada: 'atencao' }[o.gravidade] || ''">{{ GRAVIDADES[o.gravidade] }}</span></td>
              <td>{{ o.descricao }}</td>
              <td>{{ o.status === 'encerrada' ? 'Encerrada' : 'Aberta' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="painel">
      <h2>Dados cadastrais</h2>
      <dl class="dados">
        <div><dt>Posto / graduação</dt><dd>{{ aluno.posto }}</dd></div>
        <div><dt>Tipo sanguíneo</dt><dd>{{ aluno.tipoSanguineo || '—' }}</dd></div>
        <div><dt>Telefone</dt><dd>{{ aluno.telefone || '—' }}</dd></div>
        <div><dt>E-mail</dt><dd>{{ aluno.email || '—' }}</dd></div>
        <div><dt>Contato de emergência</dt><dd>{{ aluno.contatoEmergenciaNome || '—' }}<br />{{ aluno.contatoEmergenciaTelefone }}</dd></div>
        <div><dt>Tamanhos</dt><dd>Roupa {{ aluno.tamanhoRoupa || '—' }}, bota {{ aluno.tamanhoBota || '—' }}</dd></div>
        <div v-if="aluno.observacoes" class="inteiro"><dt>Observações</dt><dd>{{ aluno.observacoes }}</dd></div>
      </dl>
    </section>

    <!-- Modais da coordenação -->
    <AlunoFormulario v-if="ehCoord" :aberto="editando" :aluno="aluno" @fechar="editando = false" />

    <JanelaModal :aberto="liberando" titulo="Liberar fase por exceção" @fechar="liberando = false">
      <form id="form-liberacao" class="grade-form" @submit.prevent="liberarFase">
        <p class="inteiro sutil">
          A fase será considerada concluída mesmo sem todos os critérios cumpridos. O motivo fica registrado na ficha e na auditoria.
        </p>
        <label class="campo inteiro">
          <span>Fase <b class="obrig">*</b></span>
          <select v-model="liberacao.faseId" required>
            <option value="" disabled>Selecione</option>
            <option v-for="f in turma.fases" :key="f.id" :value="f.id" :disabled="resumo?.fases?.[f.id]?.status === 'concluida'">
              {{ f.nome }} ({{ STATUS_FASE[resumo?.fases?.[f.id]?.status] || 'sem dados' }})
            </option>
          </select>
        </label>
        <label class="campo inteiro">
          <span>Motivo <b class="obrig">*</b></span>
          <textarea v-model="liberacao.motivo" required minlength="10" placeholder="Ex.: aproveitamento de curso anterior comprovado por certificado"></textarea>
        </label>
      </form>
      <template #rodape>
        <button class="btn" @click="liberando = false">Cancelar</button>
        <button class="btn btn-primario" form="form-liberacao">Liberar fase</button>
      </template>
    </JanelaModal>

    <JanelaModal :aberto="desligando" titulo="Desligar aluno do curso" @fechar="desligando = false">
      <form id="form-desligamento" class="grade-form" @submit.prevent="desligar">
        <p class="inteiro">O aluno deixa de aparecer no painel e na chamada. Os registros continuam preservados.</p>
        <label class="campo">
          <span>Data <b class="obrig">*</b></span>
          <input v-model="desligamento.data" type="date" required />
        </label>
        <label class="campo inteiro">
          <span>Motivo <b class="obrig">*</b></span>
          <textarea v-model="desligamento.motivo" required minlength="10" placeholder="Ex.: excedeu o limite de faltas; a pedido; inaptidão médica"></textarea>
        </label>
      </form>
      <template #rodape>
        <button class="btn" @click="desligando = false">Cancelar</button>
        <button class="btn btn-perigo-cheio" form="form-desligamento">Confirmar desligamento</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.identidade { display: flex; flex-wrap: wrap; gap: 1rem; color: var(--texto-2); font-size: 0.9rem; margin: 0 0 0.2rem; }
.totais {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 1px; margin: 0 0 1.25rem; background: var(--linha);
  border: 1px solid var(--linha); border-radius: var(--raio); overflow: hidden;
}
.totais > div { background: var(--superficie); padding: 0.8rem 1rem; }
.totais dt { font-size: 0.8rem; color: var(--texto-2); }
.totais dd { margin: 0; font-family: var(--fonte-titulo); font-size: 1.5rem; font-weight: 600; }
.totais dd.atencao { color: var(--ambar); }
.totais dd.critico { color: var(--vermelho); }
.totais small { font-family: var(--fonte); font-size: 0.85rem; font-weight: 400; color: var(--texto-2); }

.fases { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.fases > li { padding: 1rem 0; border-top: 1px solid var(--linha); }
.fases > li:first-child { border-top: 0; padding-top: 0; }
.fase-topo { display: flex; gap: 1rem; align-items: center; justify-content: space-between; }
.fase-topo small { color: var(--texto-2); }
.tanque-ficha { width: 11rem; flex: 0 0 11rem; }
.fase-detalhes { display: flex; flex-wrap: wrap; gap: 0.5rem 2rem; margin-top: 0.6rem; font-size: 0.9rem; }
.fase-detalhes > div { display: flex; flex-direction: column; }
.disciplina { display: inline-block; margin-right: 0.75rem; font-weight: 500; }
.disciplina.abaixo { color: var(--vermelho); }
.pendentes { margin: 0.5rem 0 0; font-size: 0.88rem; color: var(--ambar); }
.liberacao { margin: 0.6rem 0 0; display: flex; justify-content: space-between; gap: 1rem; align-items: center; }
.itens { display: flex; flex-wrap: wrap; gap: 0.25rem; margin-top: 0.3rem; }
.itens .selo { font-size: 0.72rem; }
.inteiro { grid-column: 1 / -1; }
@media (max-width: 640px) {
  .fase-topo { flex-direction: column; align-items: stretch; }
  .tanque-ficha { width: 100%; flex-basis: auto; }
}
</style>
