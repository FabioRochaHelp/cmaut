<script setup>
import { ref, watch } from 'vue'
import { collection, db, doc, serverTimestamp, setDoc, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useGravar } from '@/composables/gravar'
import { POSTOS, TIPOS_SANGUINEOS } from '@/utils/constantes'
import { atualizarProgressao } from '@/utils/progressao'
import JanelaModal from './JanelaModal.vue'

const props = defineProps({ aberto: Boolean, aluno: { type: Object, default: null } })
const emit = defineEmits(['fechar'])
const turma = useTurmaStore()
const { gravar } = useGravar()

const vazio = () => ({
  numero: '',
  nome: '',
  nomeGuerra: '',
  re: '',
  posto: 'Soldado',
  opm: '',
  telefone: '',
  email: '',
  tipoSanguineo: '',
  contatoEmergenciaNome: '',
  contatoEmergenciaTelefone: '',
  tamanhoRoupa: '',
  tamanhoBota: '',
  // Dados para o certificado (planilha enviada à ESB)
  dataNascimento: '',
  naturalidade: '',
  uf: '',
  nomePai: '',
  nomeMae: '',
  observacoes: ''
})
const form = ref(vazio())
const salvando = ref(false)

watch(
  () => props.aberto,
  (v) => {
    if (!v) return
    form.value = props.aluno ? { ...vazio(), ...pick(props.aluno) } : vazio()
    if (!props.aluno) {
      const maior = Math.max(0, ...turma.alunos.map((a) => Number(a.numero) || 0))
      form.value.numero = String(maior + 1).padStart(2, '0')
    }
  }
)

function pick(a) {
  return Object.fromEntries(Object.keys(vazio()).map((k) => [k, a[k] ?? '']))
}

async function salvar() {
  const dados = Object.fromEntries(Object.entries(form.value).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]))
  dados.uf = dados.uf.toUpperCase()
  salvando.value = true
  const novoRef = props.aluno ? null : doc(collection(db, 'turmas', turma.turmaId, 'alunos'))
  const ok = await gravar(
    () =>
      props.aluno
        ? updateDoc(doc(db, 'turmas', turma.turmaId, 'alunos', props.aluno.id), { ...dados, atualizadoEm: serverTimestamp() })
        : setDoc(novoRef, {
            ...dados,
            situacao: 'ativo',
            liberacoes: {},
            criadoEm: serverTimestamp()
          }),
    { sucesso: props.aluno ? 'Dados do aluno atualizados.' : 'Aluno cadastrado.' }
  )
  salvando.value = false
  // Aluno novo já nasce com o resumo (todas as fases a cumprir)
  if (ok && novoRef) atualizarProgressao(turma.turmaId, [novoRef.id])
  if (ok) emit('fechar')
}
</script>

<template>
  <JanelaModal :aberto="aberto" :titulo="aluno ? 'Editar aluno' : 'Cadastrar aluno'" largura="760px" @fechar="emit('fechar')">
    <form id="form-aluno" class="grade-form" @submit.prevent="salvar">
      <label class="campo">
        <span>Número no curso</span>
        <input v-model="form.numero" inputmode="numeric" />
      </label>
      <label class="campo">
        <span>Posto / graduação <b class="obrig">*</b></span>
        <select v-model="form.posto" required>
          <option v-for="p in POSTOS" :key="p">{{ p }}</option>
        </select>
      </label>
      <label class="campo">
        <span>RE <b class="obrig">*</b></span>
        <input v-model="form.re" required />
      </label>
      <label class="campo inteiro">
        <span>Nome completo <b class="obrig">*</b></span>
        <input v-model="form.nome" required autocomplete="off" />
      </label>
      <label class="campo">
        <span>Nome de guerra <b class="obrig">*</b></span>
        <input v-model="form.nomeGuerra" required />
      </label>
      <label class="campo">
        <span>OPM de origem</span>
        <input v-model="form.opm" placeholder="Ex.: 14º GB, 2º SGB" />
      </label>
      <label class="campo">
        <span>Tipo sanguíneo</span>
        <select v-model="form.tipoSanguineo">
          <option value="">Não informado</option>
          <option v-for="t in TIPOS_SANGUINEOS" :key="t">{{ t }}</option>
        </select>
      </label>
      <label class="campo">
        <span>Telefone</span>
        <input v-model="form.telefone" type="tel" />
      </label>
      <label class="campo">
        <span>E-mail</span>
        <input v-model="form.email" type="email" />
      </label>
      <label class="campo">
        <span>Contato de emergência</span>
        <input v-model="form.contatoEmergenciaNome" placeholder="Nome e parentesco" />
      </label>
      <label class="campo">
        <span>Telefone de emergência</span>
        <input v-model="form.contatoEmergenciaTelefone" type="tel" />
      </label>
      <label class="campo">
        <span>Tamanho da roupa</span>
        <input v-model="form.tamanhoRoupa" placeholder="P, M, G, GG" />
      </label>
      <label class="campo">
        <span>Tamanho da bota / nadadeira</span>
        <input v-model="form.tamanhoBota" />
      </label>
      <fieldset class="inteiro certificado">
        <legend>Dados para o certificado</legend>
        <div class="grade-form">
          <label class="campo">
            <span>Data de nascimento</span>
            <input v-model="form.dataNascimento" type="date" />
          </label>
          <label class="campo">
            <span>Naturalidade</span>
            <input v-model="form.naturalidade" placeholder="Cidade" />
          </label>
          <label class="campo">
            <span>UF</span>
            <input v-model="form.uf" maxlength="2" placeholder="SP" style="text-transform: uppercase" />
          </label>
          <label class="campo">
            <span>Nome do pai</span>
            <input v-model="form.nomePai" />
          </label>
          <label class="campo">
            <span>Nome da mãe</span>
            <input v-model="form.nomeMae" />
          </label>
        </div>
      </fieldset>
      <label class="campo inteiro">
        <span>Observações</span>
        <textarea v-model="form.observacoes" rows="2"></textarea>
      </label>
    </form>
    <template #rodape>
      <button class="btn" type="button" @click="emit('fechar')">Cancelar</button>
      <button class="btn btn-primario" form="form-aluno" :disabled="salvando">
        {{ aluno ? 'Salvar alterações' : 'Cadastrar aluno' }}
      </button>
    </template>
  </JanelaModal>
</template>

<style scoped>
.certificado { border: 1px solid var(--linha); border-radius: var(--raio-p); padding: 0.6rem 0.9rem 0.9rem; }
.certificado legend { padding: 0 0.3rem; font-weight: 600; }
</style>
