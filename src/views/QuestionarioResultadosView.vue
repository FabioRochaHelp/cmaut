<script setup>
// Resultados agregados da avaliação do corpo docente (sem identificar o aluno)
import { computed } from 'vue'
import { collection, db, doc, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { QUESTOES_CURSO, QUESTOES_DOCENTE } from '@/utils/constantes'
import { rotuloDocente } from '@/utils/nomes'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Icone from '@/components/Icone.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()

const { itens: respostas } = useColecao(() =>
  turma.turmaId ? collection(db, 'turmas', turma.turmaId, 'questionarios') : null
)

const media = (valores) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null)
const fmt = (n) => (n === null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))

const porDocente = computed(() =>
  turma.docentes.map((d) => {
    const avaliacoes = respostas.value.map((r) => r.respostas?.docentes?.[d.id]).filter(Boolean)
    const questoes = QUESTOES_DOCENTE.map((q) => ({ ...q, media: media(avaliacoes.map((a) => a[q.id]).filter(Number.isFinite)) }))
    const geral = media(questoes.map((q) => q.media).filter((m) => m !== null))
    return { docente: d, n: avaliacoes.length, questoes, geral }
  })
)
const curso = computed(() =>
  QUESTOES_CURSO.map((q) => ({ ...q, media: media(respostas.value.map((r) => r.respostas?.curso?.[q.id]).filter(Number.isFinite)) }))
)
// Comentários sem ordem de envio, para não associar ao aluno
const comentarios = computed(() => respostas.value.map((r) => r.comentarios).filter(Boolean).sort())

async function alternarAbertura() {
  const abrir = !turma.turma?.questionarioAberto
  await gravar(() => updateDoc(doc(db, 'turmas', turma.turmaId), { questionarioAberto: abrir }), {
    sucesso: abrir ? 'Questionário aberto para os alunos.' : 'Questionário fechado.'
  })
}
const imprimir = () => window.print()
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Avaliação do corpo docente</h1>
        <p>
          {{ respostas.length }} de {{ turma.alunosAtivos.length }} alunos responderam. Médias de 1 (ruim) a 5 (excelente).
          <span class="selo" :class="turma.turma?.questionarioAberto ? 'ok' : ''">{{ turma.turma?.questionarioAberto ? 'Aberto' : 'Fechado' }}</span>
        </p>
      </div>
      <div class="acoes nao-imprimir">
        <button class="btn" @click="imprimir"><Icone nome="imprimir" :tamanho="18" /> Imprimir</button>
        <button v-if="auth.pode('coordenador')" class="btn btn-primario" @click="alternarAbertura">
          {{ turma.turma?.questionarioAberto ? 'Fechar questionário' : 'Abrir para os alunos' }}
        </button>
      </div>
    </div>

    <EstadoVazio
      v-if="!turma.docentes.length"
      class="painel"
      titulo="Nenhum docente cadastrado"
      texto="O questionário avalia os docentes cadastrados em Corpo docente."
    />

    <template v-else>
      <section class="painel sem-padding">
        <header><h2>Docentes</h2></header>
        <div class="rolagem">
          <table class="tabela">
            <thead>
              <tr>
                <th>Docente</th>
                <th v-for="q in QUESTOES_DOCENTE" :key="q.id" class="direita">{{ q.texto }}</th>
                <th class="direita">Média</th>
                <th class="direita">Respostas</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in porDocente" :key="l.docente.id">
                <td><strong>{{ rotuloDocente(l.docente) }}</strong><div class="sutil">{{ l.docente.opm }}</div></td>
                <td v-for="q in l.questoes" :key="q.id" class="direita num">{{ fmt(q.media) }}</td>
                <td class="direita num"><strong>{{ fmt(l.geral) }}</strong></td>
                <td class="direita num">{{ l.n }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="duas-colunas">
        <section class="painel">
          <h2>O curso</h2>
          <dl class="curso">
            <div v-for="q in curso" :key="q.id"><dt>{{ q.texto }}</dt><dd class="num">{{ fmt(q.media) }}</dd></div>
          </dl>
        </section>
        <section class="painel">
          <h2>Comentários</h2>
          <p v-if="!comentarios.length" class="sutil">Nenhum comentário.</p>
          <ul v-else class="comentarios">
            <li v-for="(c, i) in comentarios" :key="i">{{ c }}</li>
          </ul>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.curso { margin: 0; }
.curso div { display: flex; justify-content: space-between; gap: 1rem; padding: 0.45rem 0; border-top: 1px solid var(--linha); }
.curso div:first-child { border-top: 0; }
.curso dd { margin: 0; font-weight: 600; }
.comentarios { margin: 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.5rem; }
.selo { margin-left: 0.4rem; }
</style>
