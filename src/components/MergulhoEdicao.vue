<script setup>
// Edição de mergulho pendente (direto) ou retificação de validado (via Function,
// com justificativa obrigatória e versão anterior preservada).
import { computed, ref, watch } from 'vue'
import { collection, db, doc, runTransaction, serverTimestamp, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useGravar } from '@/composables/gravar'
import { useUiStore } from '@/stores/ui'
import { AMBIENTES } from '@/utils/constantes'
import { traduzirErro } from '@/utils/erros'
import { atualizarProgressao } from '@/utils/progressao'
import { rotuloUd } from '@/utils/curriculo'
import JanelaModal from './JanelaModal.vue'

const props = defineProps({ mergulho: { type: Object, default: null } })
const emit = defineEmits(['fechar'])
const turma = useTurmaStore()
const auth = useAuthStore()
const ui = useUiStore()
const { gravar } = useGravar()

const CAMPOS = [
  'data', 'faseId', 'local', 'ambiente', 'entrada', 'saida', 'profundidadeMax', 'tempoFundo',
  'cilindro', 'pressaoInicial', 'pressaoFinal', 'visibilidade', 'temperatura', 'paradaSeguranca',
  'descompressao', 'observacoes', 'assuntoId', 'noturno', 'roupaSeca', 'embarcado'
]
const BOOLEANOS = ['paradaSeguranca', 'noturno', 'roupaSeca', 'embarcado']
const NUMEROS = ['profundidadeMax', 'tempoFundo', 'pressaoInicial', 'pressaoFinal', 'visibilidade', 'temperatura']

const form = ref({})
const justificativa = ref('')
const salvando = ref(false)
const retificacao = computed(() => props.mergulho?.status === 'validado')

watch(
  () => props.mergulho,
  (m) => {
    if (!m) return
    form.value = Object.fromEntries(CAMPOS.map((c) => [c, m[c] ?? (NUMEROS.includes(c) ? '' : BOOLEANOS.includes(c) ? false : '')]))
    justificativa.value = ''
  }
)

function alteracoes() {
  const m = props.mergulho
  const saida = {}
  for (const c of CAMPOS) {
    let v = form.value[c]
    if (NUMEROS.includes(c)) v = v === '' || v === null ? null : Number(v)
    if (typeof v === 'string') v = v.trim()
    if (c === 'assuntoId' && !v) v = null
    // Registros antigos não têm os campos booleanos: ausente equivale a false
    const antes = BOOLEANOS.includes(c) ? Boolean(m[c]) : m[c] ?? null
    if (antes !== (v ?? null)) saida[c] = v
  }
  return saida
}

// Grava a versão anterior e a alteração na mesma transação (as regras exigem as duas)
async function retificar(mudou) {
  const just = justificativa.value.trim()
  if (just.length < 10) throw new Error('Descreva a justificativa da retificação (mínimo 10 caracteres).')
  const ref_ = doc(db, 'turmas', turma.turmaId, 'mergulhos', props.mergulho.id)
  const versaoRef = doc(collection(ref_, 'versoes'))
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref_)
    if (!snap.exists()) throw new Error('Mergulho não encontrado.')
    if (snap.data().status !== 'validado') throw new Error('Mergulhos pendentes são editados diretamente, sem retificação.')
    tx.set(versaoRef, {
      dadosAnteriores: snap.data(),
      alteracoes: mudou,
      justificativa: just,
      por: auth.uid,
      porNome: auth.nome,
      em: serverTimestamp()
    })
    tx.update(ref_, {
      ...mudou,
      retificado: true,
      ultimaRetificacao: { por: auth.uid, porNome: auth.nome, justificativa: just, versaoId: versaoRef.id, em: serverTimestamp() }
    })
  })
}

async function salvar() {
  const mudou = alteracoes()
  if (!Object.keys(mudou).length) {
    ui.avisar('Nenhuma alteração feita.', 'aviso')
    return
  }
  salvando.value = true
  if (retificacao.value) {
    try {
      await retificar(mudou)
      atualizarProgressao(turma.turmaId, [props.mergulho.alunoId])
      ui.avisar('Mergulho retificado. A versão anterior foi preservada.')
      emit('fechar')
    } catch (e) {
      ui.avisar(traduzirErro(e), 'erro')
    }
  } else {
    const ok = await gravar(() => updateDoc(doc(db, 'turmas', turma.turmaId, 'mergulhos', props.mergulho.id), mudou), {
      sucesso: 'Mergulho atualizado.'
    })
    if (ok) emit('fechar')
  }
  salvando.value = false
}
</script>

<template>
  <JanelaModal
    :aberto="Boolean(mergulho)"
    :titulo="retificacao ? 'Retificar mergulho validado' : 'Editar mergulho'"
    largura="820px"
    @fechar="emit('fechar')"
  >
    <template v-if="mergulho">
      <div v-if="retificacao" class="aviso atencao">
        Este registro já foi validado. A retificação exige justificativa e mantém a versão anterior no histórico.
      </div>
      <p><strong>{{ mergulho.alunoNome }}</strong></p>
      <form id="form-edicao-mergulho" class="grade-form" @submit.prevent="salvar">
        <label class="campo"><span>Data</span><input v-model="form.data" type="date" required /></label>
        <label class="campo">
          <span>Fase</span>
          <select v-model="form.faseId" required>
            <option v-for="f in turma.fases" :key="f.id" :value="f.id">{{ f.nome }}</option>
          </select>
        </label>
        <label class="campo">
          <span>Ambiente</span>
          <select v-model="form.ambiente">
            <option v-for="(r, k) in AMBIENTES" :key="k" :value="k">{{ r }}</option>
          </select>
        </label>
        <label class="campo"><span>Local</span><input v-model="form.local" /></label>
        <label class="campo"><span>Entrada</span><input v-model="form.entrada" type="time" /></label>
        <label class="campo"><span>Saída</span><input v-model="form.saida" type="time" /></label>
        <label class="campo"><span>Profundidade máx. (m)</span><input v-model="form.profundidadeMax" type="number" step="0.1" min="0" max="60" required /></label>
        <label class="campo"><span>Tempo de fundo (min)</span><input v-model="form.tempoFundo" type="number" min="1" max="300" required /></label>
        <label class="campo"><span>Cilindro</span><input v-model="form.cilindro" /></label>
        <label class="campo"><span>Pressão inicial (bar)</span><input v-model="form.pressaoInicial" type="number" /></label>
        <label class="campo"><span>Pressão final (bar)</span><input v-model="form.pressaoFinal" type="number" /></label>
        <label class="campo"><span>Visibilidade (m)</span><input v-model="form.visibilidade" type="number" step="0.1" /></label>
        <label class="campo"><span>Temperatura (°C)</span><input v-model="form.temperatura" type="number" step="0.1" /></label>
        <label class="campo"><span>Descompressão</span><input v-model="form.descompressao" /></label>
        <label v-if="turma.assuntos.length" class="campo inteiro">
          <span>Exercício do currículo</span>
          <select v-model="form.assuntoId">
            <option value="">Não vinculado</option>
            <option v-for="a in turma.assuntos.filter((x) => x.pratico && x.materia.id === 'M2')" :key="a.id" :value="a.id">
              {{ rotuloUd(a.ud) }} – {{ a.nome }}
            </option>
          </select>
        </label>
        <label class="opcao"><input v-model="form.paradaSeguranca" type="checkbox" /> Parada de segurança</label>
        <label class="opcao"><input v-model="form.noturno" type="checkbox" /> Noturno</label>
        <label class="opcao"><input v-model="form.roupaSeca" type="checkbox" /> Roupa seca</label>
        <label class="opcao"><input v-model="form.embarcado" type="checkbox" /> Embarcado</label>
        <label class="campo inteiro"><span>Observações</span><textarea v-model="form.observacoes" rows="2"></textarea></label>
        <label v-if="retificacao" class="campo inteiro">
          <span>Justificativa da retificação <b class="obrig">*</b></span>
          <textarea v-model="justificativa" required minlength="10" placeholder="Ex.: tempo de fundo lançado com erro; conferido no computador de mergulho"></textarea>
        </label>
      </form>
    </template>
    <template #rodape>
      <button class="btn" type="button" @click="emit('fechar')">Cancelar</button>
      <button class="btn btn-primario" form="form-edicao-mergulho" :disabled="salvando">
        {{ retificacao ? 'Retificar' : 'Salvar alterações' }}
      </button>
    </template>
  </JanelaModal>
</template>
