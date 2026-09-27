<script setup>
// Corpo docente da turma, com ou sem conta no sistema (instrutores de outras
// OPM, empresas parceiras). Usado no QTS, nos mergulhos e no questionário docente.
import { ref } from 'vue'
import { collection, db, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useGravar } from '@/composables/gravar'
import { loteDividido } from '@/utils/lotes'
import { rotuloDocente } from '@/utils/nomes'
import JanelaModal from '@/components/JanelaModal.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()

const CAMPOS = ['posto', 're', 'nome', 'nomeGuerra', 'opm', 'telefone', 'email']
const vazio = () => Object.fromEntries(CAMPOS.map((c) => [c, '']))

const aberto = ref(false)
const editandoId = ref(null)
const form = ref(vazio())

function abrir(d = null) {
  editandoId.value = d?.id || null
  form.value = d ? Object.fromEntries(CAMPOS.map((c) => [c, d[c] || ''])) : vazio()
  aberto.value = true
}

const limpo = (f) => Object.fromEntries(CAMPOS.map((c) => [c, String(f[c] || '').trim()]))

async function salvar() {
  const col = collection(db, 'turmas', turma.turmaId, 'docentes')
  const dados = limpo(form.value)
  const ok = await gravar(
    () =>
      editandoId.value
        ? updateDoc(doc(col, editandoId.value), dados)
        : setDoc(doc(col), { ...dados, criadoEm: serverTimestamp() }),
    { sucesso: 'Docente salvo.' }
  )
  if (ok) aberto.value = false
}

async function excluir(d) {
  if (!confirm(`Remover ${rotuloDocente(d)} do corpo docente?`)) return
  await gravar(() => deleteDoc(doc(db, 'turmas', turma.turmaId, 'docentes', d.id)), { sucesso: 'Docente removido.' })
}

// ---------- Importação colando da planilha (aba INSTRUTORES) ----------
// Colunas: posto/grad., RE, nome completo, nome de guerra, OPM, telefone, e-mail
const importando = ref(false)
const texto = ref('')
const previa = ref([])

function interpretar() {
  const existentes = new Set(turma.docentes.map((d) => String(d.re || d.nome || '').trim().toLowerCase()))
  previa.value = texto.value
    .split(/\r?\n/)
    .map((linha) => linha.split('\t').map((c) => c.trim()))
    .filter((c) => c.length >= 3 && c[2] && !/nome completo/i.test(c[2]))
    .map((c) => ({ posto: c[0], re: c[1], nome: c[2], nomeGuerra: c[3] || '', opm: c[4] || '', telefone: c[5] || '', email: c[6] || '' }))
    .filter((d) => !existentes.has((d.re || d.nome).toLowerCase()))
}

async function importar() {
  const lote = loteDividido(db)
  const col = collection(db, 'turmas', turma.turmaId, 'docentes')
  previa.value.forEach((d) => lote.set(doc(col), { ...limpo(d), criadoEm: serverTimestamp() }))
  const ok = await gravar(() => lote.commit(), { sucesso: `${previa.value.length} docente(s) importado(s).` })
  if (ok) {
    importando.value = false
    texto.value = ''
    previa.value = []
  }
}
function abrirImportacao() {
  texto.value = ''
  previa.value = []
  importando.value = true
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Corpo docente</h1>
        <p>Instrutores e professores da turma, inclusive de outras OPM, sem conta no sistema. Aparecem no QTS, nos mergulhos e na avaliação docente.</p>
      </div>
      <div v-if="auth.pode('coordenador')" class="acoes">
        <button class="btn" @click="abrirImportacao">Colar da planilha</button>
        <button class="btn btn-primario" @click="abrir()">Adicionar docente</button>
      </div>
    </div>

    <section class="painel sem-padding">
      <EstadoVazio v-if="!turma.docentes.length" titulo="Nenhum docente cadastrado" texto="Cadastre os instrutores ou cole a lista da planilha do curso." />
      <div v-else class="rolagem">
        <table class="tabela">
          <thead>
            <tr><th>Posto / grad.</th><th>Nome de guerra</th><th>Nome completo</th><th>RE</th><th>OPM</th><th>Contato</th><th v-if="auth.pode('coordenador')"></th></tr>
          </thead>
          <tbody>
            <tr v-for="d in turma.docentes" :key="d.id">
              <td>{{ d.posto }}</td>
              <td><strong>{{ d.nomeGuerra || '—' }}</strong></td>
              <td>{{ d.nome }}</td>
              <td class="num">{{ d.re }}</td>
              <td>{{ d.opm }}</td>
              <td>{{ d.telefone }}<div class="sutil">{{ d.email }}</div></td>
              <td v-if="auth.pode('coordenador')" class="direita">
                <div class="acoes" style="justify-content: flex-end; flex-wrap: nowrap">
                  <button class="btn btn-sutil btn-p" @click="abrir(d)">Editar</button>
                  <button class="btn btn-sutil btn-p" style="color: var(--vermelho)" @click="excluir(d)">Remover</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <JanelaModal :aberto="aberto" :titulo="editandoId ? 'Editar docente' : 'Adicionar docente'" @fechar="aberto = false">
      <form id="form-docente" class="grade-form" @submit.prevent="salvar">
        <label class="campo"><span>Posto / graduação <b class="obrig">*</b></span><input v-model="form.posto" required placeholder="Ex.: Cap PM, 2º Sgt PM" /></label>
        <label class="campo"><span>Nome de guerra <b class="obrig">*</b></span><input v-model="form.nomeGuerra" required /></label>
        <label class="campo inteiro"><span>Nome completo</span><input v-model="form.nome" /></label>
        <label class="campo"><span>RE</span><input v-model="form.re" /></label>
        <label class="campo"><span>OPM</span><input v-model="form.opm" /></label>
        <label class="campo"><span>Telefone</span><input v-model="form.telefone" type="tel" /></label>
        <label class="campo"><span>E-mail</span><input v-model="form.email" type="email" /></label>
      </form>
      <template #rodape>
        <button class="btn" @click="aberto = false">Cancelar</button>
        <button class="btn btn-primario" form="form-docente">Salvar</button>
      </template>
    </JanelaModal>

    <JanelaModal :aberto="importando" titulo="Colar lista de docentes" largura="820px" @fechar="importando = false">
      <p class="sutil">
        Na planilha, selecione as linhas da aba INSTRUTORES (colunas Posto/Grad., RE, Nome completo, Nome de guerra, OPM, Telefone, E-mail), copie e cole abaixo.
        Docentes já cadastrados (mesmo RE ou nome) são ignorados.
      </p>
      <textarea v-model="texto" rows="8" class="colar" @input="interpretar"></textarea>
      <div v-if="previa.length" class="rolagem" style="margin-top: 0.75rem">
        <table class="tabela">
          <thead><tr><th>Posto</th><th>Nome de guerra</th><th>Nome</th><th>RE</th><th>OPM</th></tr></thead>
          <tbody>
            <tr v-for="(d, i) in previa" :key="i"><td>{{ d.posto }}</td><td>{{ d.nomeGuerra }}</td><td>{{ d.nome }}</td><td>{{ d.re }}</td><td>{{ d.opm }}</td></tr>
          </tbody>
        </table>
      </div>
      <template #rodape>
        <button class="btn" @click="importando = false">Cancelar</button>
        <button class="btn btn-primario" :disabled="!previa.length" @click="importar">Importar {{ previa.length || '' }}</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.colar { width: 100%; font-family: ui-monospace, monospace; font-size: 0.85rem; }
</style>
