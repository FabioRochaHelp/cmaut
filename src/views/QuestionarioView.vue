<script setup>
// Avaliação do corpo docente pelo aluno (CEP: questionário ao final do curso).
// Uma resposta por aluno, sem alteração; a coordenação vê só os resultados agregados.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { db, doc, onSnapshot, serverTimestamp, setDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useGravar } from '@/composables/gravar'
import { useUiStore } from '@/stores/ui'
import { ESCALA_AVALIACAO, QUESTOES_CURSO, QUESTOES_DOCENTE } from '@/utils/constantes'
import { rotuloDocente } from '@/utils/nomes'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const ui = useUiStore()
const { gravar } = useGravar()

const alunoId = computed(() => auth.dados?.alunoId)
const respondido = ref(false)
let parar = null
watch(
  () => [turma.turmaId, alunoId.value],
  ([t, a]) => {
    parar?.()
    if (!t || !a) return
    parar = onSnapshot(doc(db, 'turmas', t, 'questionarios', a), (s) => (respondido.value = s.exists()), () => {})
  },
  { immediate: true }
)
onBeforeUnmount(() => parar?.())

const notasDocentes = ref({})
const semAula = ref({})
const notasCurso = ref({})
const comentarios = ref('')
const enviando = ref(false)

function marcarDocente(id, q, v) {
  notasDocentes.value = { ...notasDocentes.value, [id]: { ...(notasDocentes.value[id] || {}), [q]: v } }
}

async function enviar() {
  const docentes = {}
  for (const d of turma.docentes) {
    if (semAula.value[d.id]) continue
    const n = notasDocentes.value[d.id] || {}
    if (QUESTOES_DOCENTE.some((q) => !n[q.id])) {
      ui.avisar(`Avalie todos os itens de ${rotuloDocente(d)} ou marque "não tive aula".`, 'erro')
      return
    }
    docentes[d.id] = n
  }
  if (QUESTOES_CURSO.some((q) => !notasCurso.value[q.id])) {
    ui.avisar('Avalie todos os itens sobre o curso.', 'erro')
    return
  }
  if (!confirm('Enviar a avaliação? Depois de enviada, ela não pode ser alterada.')) return
  enviando.value = true
  await gravar(
    () =>
      setDoc(doc(db, 'turmas', turma.turmaId, 'questionarios', alunoId.value), {
        respostas: { docentes, curso: { ...notasCurso.value } },
        comentarios: comentarios.value.trim(),
        enviadoEm: serverTimestamp()
      }),
    { sucesso: 'Avaliação enviada. Obrigado.' }
  )
  enviando.value = false
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Avaliação do corpo docente</h1>
        <p>Sua opinião ajuda a melhorar as próximas turmas. A coordenação vê apenas os resultados em conjunto.</p>
      </div>
    </div>

    <EstadoVazio v-if="respondido" class="painel" titulo="Avaliação enviada" texto="Você já respondeu o questionário desta turma. Obrigado." />
    <EstadoVazio
      v-else-if="!turma.turma?.questionarioAberto"
      class="painel"
      titulo="Questionário fechado"
      texto="A coordenação abre o questionário ao final do curso."
    />

    <form v-else @submit.prevent="enviar">
      <section v-for="d in turma.docentes" :key="d.id" class="painel">
        <header>
          <div>
            <h2>{{ rotuloDocente(d) }}</h2>
            <small class="sutil">{{ d.opm }}</small>
          </div>
          <label class="opcao"><input v-model="semAula[d.id]" type="checkbox" /> Não tive aula</label>
        </header>
        <div v-if="!semAula[d.id]" class="questoes">
          <div v-for="q in QUESTOES_DOCENTE" :key="q.id" class="questao">
            <span>{{ q.texto }}</span>
            <div class="segmentado escala" role="radiogroup" :aria-label="`${q.texto}: ${rotuloDocente(d)}`">
              <button
                v-for="(r, v) in ESCALA_AVALIACAO"
                :key="v"
                type="button"
                role="radio"
                :aria-checked="notasDocentes[d.id]?.[q.id] === Number(v)"
                :class="{ ativo: notasDocentes[d.id]?.[q.id] === Number(v) }"
                :title="r"
                @click="marcarDocente(d.id, q.id, Number(v))"
              >
                {{ v }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="painel">
        <h2>O curso</h2>
        <div class="questoes">
          <div v-for="q in QUESTOES_CURSO" :key="q.id" class="questao">
            <span>{{ q.texto }}</span>
            <div class="segmentado escala" role="radiogroup" :aria-label="q.texto">
              <button
                v-for="(r, v) in ESCALA_AVALIACAO"
                :key="v"
                type="button"
                role="radio"
                :aria-checked="notasCurso[q.id] === Number(v)"
                :class="{ ativo: notasCurso[q.id] === Number(v) }"
                :title="r"
                @click="notasCurso = { ...notasCurso, [q.id]: Number(v) }"
              >
                {{ v }}
              </button>
            </div>
          </div>
        </div>
        <p class="sutil legenda">1 = Ruim, 2 = Regular, 3 = Bom, 4 = Muito bom, 5 = Excelente</p>
        <label class="campo">
          <span>Comentários e sugestões</span>
          <textarea v-model="comentarios" rows="4"></textarea>
        </label>
      </section>

      <div class="acoes" style="justify-content: flex-end">
        <button class="btn btn-primario" :disabled="enviando">Enviar avaliação</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.questoes { display: flex; flex-direction: column; }
.questao { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0.5rem 0; border-top: 1px solid var(--linha); }
.questao:first-child { border-top: 0; }
.escala button { min-width: 2.6rem; min-height: 2.6rem; }
.legenda { font-size: 0.85rem; }
@media (max-width: 560px) { .questao { flex-direction: column; align-items: stretch; } .escala { display: flex; } .escala button { flex: 1; } }
</style>
