<script setup>
// Quadro de Trabalho Semanal: atividades da semana por dia, com horas-aula,
// assunto do currículo e docentes. Montado a partir das atividades da chamada.
import { computed, ref } from 'vue'
import { collection, db } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useColecao } from '@/composables/firestore'
import { TIPOS_ATIVIDADE } from '@/utils/constantes'
import { fmtData, hoje } from '@/utils/datas'
import { rotuloUd } from '@/utils/curriculo'
import Icone from '@/components/Icone.vue'

const turma = useTurmaStore()
const { itens: atividades } = useColecao(() =>
  turma.turmaId ? collection(db, 'turmas', turma.turmaId, 'atividades') : null
)

const NOMES_DIAS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo']

const iso = (d) => d.toLocaleDateString('sv-SE')
function segundaDe(dataIso) {
  const d = new Date(`${dataIso}T12:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
function somarDias(d, n) {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

const segunda = ref(segundaDe(hoje()))
const mudarSemana = (n) => (segunda.value = somarDias(segunda.value, 7 * n))
const irParaHoje = () => (segunda.value = segundaDe(hoje()))

const dias = computed(() => {
  const lista = NOMES_DIAS.map((nome, i) => {
    const data = iso(somarDias(segunda.value, i))
    const doDia = atividades.value
      .filter((a) => a.data === data)
      .sort((a, b) => (a.horario || '99').localeCompare(b.horario || '99'))
    return { nome, data, atividades: doDia, horas: doDia.reduce((s, a) => s + (Number(a.tempos) || 0), 0) }
  })
  // Fim de semana só aparece quando há atividade (CEP permite estender a semana letiva)
  return lista.filter((d, i) => i < 5 || d.atividades.length)
})
const totalSemana = computed(() => dias.value.reduce((s, d) => s + d.horas, 0))

// Número da semana do curso, contado a partir do início da turma
const numeroSemana = computed(() => {
  const inicio = turma.turma?.inicio
  if (!inicio) return null
  const n = Math.floor((segunda.value - segundaDe(inicio)) / (7 * 86400000)) + 1
  return n >= 1 ? n : null
})

function descricaoAssunto(a) {
  const x = turma.assunto(a.assuntoId)
  return x ? `${x.materia.nome} – ${rotuloUd(x.ud)}` : TIPOS_ATIVIDADE[a.tipo] || ''
}

const imprimir = () => window.print()
</script>

<template>
  <div class="pagina qts">
    <div class="cabecalho-pagina">
      <div>
        <h1>Quadro de trabalho semanal</h1>
        <p>
          <template v-if="numeroSemana">{{ numeroSemana }}ª semana, </template>
          de {{ fmtData(dias[0].data) }} a {{ fmtData(dias[dias.length - 1].data) }}. Total de {{ totalSemana }} h-a.
        </p>
      </div>
      <div class="acoes nao-imprimir">
        <button class="btn" aria-label="Semana anterior" @click="mudarSemana(-1)">Anterior</button>
        <button class="btn" @click="irParaHoje">Esta semana</button>
        <button class="btn" aria-label="Próxima semana" @click="mudarSemana(1)">Próxima</button>
        <button class="btn" @click="imprimir"><Icone nome="imprimir" :tamanho="18" /> Imprimir</button>
      </div>
    </div>

    <p class="impressao-titulo">{{ turma.turma?.nome }}</p>

    <div class="grade-semana">
      <section v-for="d in dias" :key="d.data" class="painel sem-padding dia" :class="{ hoje: d.data === hoje() }">
        <header>
          <div>
            <h2>{{ d.nome }}</h2>
            <small class="num">{{ fmtData(d.data) }}</small>
          </div>
          <small class="num">{{ d.horas }} h-a</small>
        </header>
        <p v-if="!d.atividades.length" class="vazio-dia">Sem atividades.</p>
        <ol v-else class="lista">
          <li v-for="a in d.atividades" :key="a.id">
            <div class="linha-topo num">
              <span>{{ a.horario || '—' }}</span>
              <span>{{ a.tempos ? `${a.tempos} h-a` : 'h-a não informadas' }}</span>
            </div>
            <strong>{{ a.titulo }}</strong>
            <small class="sutil">{{ descricaoAssunto(a) }}</small>
            <small v-if="a.docentes">{{ a.docentes }}</small>
            <small v-if="a.local" class="sutil">{{ a.local }}</small>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>

<style scoped>
.grade-semana { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem; align-items: start; }
.dia { margin: 0; }
.dia.hoje { border-color: var(--azul); }
.dia header h2 { font-size: 1.05rem; }
.lista { list-style: none; margin: 0; padding: 0; }
.lista li { display: flex; flex-direction: column; gap: 0.1rem; padding: 0.6rem 1rem; border-top: 1px solid var(--linha); font-size: 0.9rem; }
.linha-topo { display: flex; justify-content: space-between; color: var(--texto-2); font-size: 0.82rem; }
.vazio-dia { margin: 0; padding: 0.75rem 1rem; color: var(--texto-3); font-size: 0.88rem; border-top: 1px solid var(--linha); }
.impressao-titulo { display: none; }
@media print {
  .impressao-titulo { display: block; font-weight: 600; margin: 0 0 0.5rem; }
  .grade-semana { grid-template-columns: repeat(5, 1fr); gap: 0.25rem; }
  .dia { border: 1px solid #999 !important; }
  .lista li { font-size: 8.5pt; padding: 0.3rem 0.4rem; }
}
</style>
