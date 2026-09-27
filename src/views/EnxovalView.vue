<script setup>
// Conferência do material individual (enxoval) de cada aluno.
// Lista de itens: turmas/{t}.enxoval (padrão da planilha do curso);
// conferência: turmas/{t}/enxoval/{alunoId}.itens = { item: true }.
import { computed, ref } from 'vue'
import { collection, db, doc, serverTimestamp, setDoc, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { ENXOVAL_PADRAO } from '@/utils/constantes'
import { nomeAluno } from '@/utils/nomes'
import JanelaModal from '@/components/JanelaModal.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()
const podeConferir = computed(() => auth.pode('coordenador', 'instrutor', 'monitor'))

const { itens: conferencias } = useColecao(() =>
  turma.turmaId ? collection(db, 'turmas', turma.turmaId, 'enxoval') : null
)
const porAluno = computed(() => Object.fromEntries(conferencias.value.map((c) => [c.id, c])))

const lista = computed(() => turma.turma?.enxoval?.length ? turma.turma.enxoval : ENXOVAL_PADRAO)
const alunos = computed(() =>
  [...turma.alunosAtivos].sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999))
)
const conferidos = (alunoId) => lista.value.filter((i) => porAluno.value[alunoId]?.itens?.[i]).length

const selecionadoId = ref('')
const selecionado = computed(() => turma.aluno(selecionadoId.value))

async function alternar(item) {
  const atual = porAluno.value[selecionadoId.value]?.itens || {}
  const itens = { ...atual, [item]: !atual[item] }
  await gravar(() =>
    setDoc(doc(db, 'turmas', turma.turmaId, 'enxoval', selecionadoId.value), {
      itens,
      atualizadoPor: auth.uid,
      atualizadoPorNome: auth.nome,
      atualizadoEm: serverTimestamp()
    })
  )
}

// ---------- Edição da lista (coordenação) ----------
const editandoLista = ref(false)
const textoLista = ref('')
function abrirLista() {
  textoLista.value = lista.value.join('\n')
  editandoLista.value = true
}
async function salvarLista() {
  const enxoval = textoLista.value.split('\n').map((l) => l.trim()).filter(Boolean)
  const ok = await gravar(() => updateDoc(doc(db, 'turmas', turma.turmaId), { enxoval }), { sucesso: 'Lista de material salva.' })
  if (ok) editandoLista.value = false
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Enxoval</h1>
        <p>Conferência do material individual de cada aluno ({{ lista.length }} itens).</p>
      </div>
      <button v-if="auth.pode('coordenador')" class="btn" @click="abrirLista">Editar lista de material</button>
    </div>

    <EstadoVazio v-if="!alunos.length" class="painel" titulo="Nenhum aluno cadastrado" />

    <div v-else class="duas-colunas">
      <section class="painel sem-padding">
        <header><h2>Alunos</h2></header>
        <ul class="alunos">
          <li v-for="a in alunos" :key="a.id">
            <button type="button" :class="{ ativo: a.id === selecionadoId }" @click="selecionadoId = a.id">
              <span><span class="num numero">{{ a.numero }}</span> {{ nomeAluno(a) }}</span>
              <span class="num contagem" :class="{ completo: conferidos(a.id) === lista.length }">{{ conferidos(a.id) }} / {{ lista.length }}</span>
            </button>
          </li>
        </ul>
      </section>

      <section class="painel sem-padding">
        <header>
          <h2>{{ selecionado ? nomeAluno(selecionado) : 'Selecione um aluno' }}</h2>
          <small v-if="porAluno[selecionadoId]?.atualizadoPorNome" class="sutil">Conferido por {{ porAluno[selecionadoId].atualizadoPorNome }}</small>
        </header>
        <p v-if="!selecionado" class="vazio">Escolha um aluno na lista para conferir o material.</p>
        <ul v-else class="itens">
          <li v-for="item in lista" :key="item">
            <label class="opcao">
              <input
                type="checkbox"
                :checked="Boolean(porAluno[selecionadoId]?.itens?.[item])"
                :disabled="!podeConferir"
                @change="alternar(item)"
              />
              {{ item }}
            </label>
          </li>
        </ul>
      </section>
    </div>

    <JanelaModal :aberto="editandoLista" titulo="Lista de material" @fechar="editandoLista = false">
      <p class="sutil">Um item por linha. Renomear um item desfaz a conferência já feita dele.</p>
      <textarea v-model="textoLista" rows="16" style="width: 100%"></textarea>
      <template #rodape>
        <button class="btn" @click="editandoLista = false">Cancelar</button>
        <button class="btn btn-primario" @click="salvarLista">Salvar lista</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.alunos, .itens { list-style: none; margin: 0; padding: 0; }
.alunos button {
  appearance: none; width: 100%; display: flex; justify-content: space-between; gap: 1rem;
  padding: 0.65rem 1.25rem; border: 0; border-top: 1px solid var(--linha); background: none;
  font: inherit; color: var(--texto); text-align: left; cursor: pointer;
}
.alunos button.ativo { background: var(--azul-fundo); }
.numero { color: var(--texto-3); font-weight: 600; margin-right: 0.3rem; }
.contagem { color: var(--ambar); font-weight: 600; }
.contagem.completo { color: var(--verde); }
.itens li { padding: 0.45rem 1.25rem; border-top: 1px solid var(--linha); }
</style>
