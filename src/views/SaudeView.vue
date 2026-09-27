<script setup>
// Setor de saúde: define aptidão (status visível à equipe) e mantém os
// dados clínicos em coleção separada, acessível somente a este perfil.
import { computed, ref } from 'vue'
import { addDoc, collection, db, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from '@/banco'
import { baixar, chamar, enviarArquivo as enviarParaApi } from '@/api'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { useGravar } from '@/composables/gravar'
import { situacaoAptidao } from '@/utils/aptidao'
import { fmtTs, isoDeTs, tsFimDoDia } from '@/utils/datas'
import { nomeAluno } from '@/utils/nomes'
import { traduzirErro } from '@/utils/erros'
import SeloAptidao from '@/components/SeloAptidao.vue'
import JanelaModal from '@/components/JanelaModal.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const ui = useUiStore()
const { gravar } = useGravar()

const filtro = ref('todos')
const ORDEM = { vencida: 0, inapto: 1, sem: 2, vencendo: 3, apto: 4 }
const lista = computed(() =>
  turma.alunosAtivos
    .map((a) => ({ ...a, apt: situacaoAptidao(turma.aptidoes[a.id]) }))
    .filter((a) => filtro.value === 'todos' || (filtro.value === 'pendencias' ? a.apt.codigo !== 'apto' : true))
    .sort((a, b) => ORDEM[a.apt.codigo] - ORDEM[b.apt.codigo] || a.nome.localeCompare(b.nome))
)

// ---------- Edição ----------
const aluno = ref(null)
const form = ref({})
const clinico = ref({ observacoes: '', exames: [] })
const documentos = ref([])
const enviando = ref(false)
let pararDocs = null

async function abrir(a) {
  aluno.value = a
  const apt = turma.aptidoes[a.id]
  form.value = { apto: apt ? apt.apto : true, validade: isoDeTs(apt?.validade) }
  clinico.value = { observacoes: '', exames: [] }
  const s = await getDoc(doc(db, 'saude', a.id)).catch(() => null)
  if (s?.exists()) clinico.value = { observacoes: s.data().observacoes || '', exames: [...(s.data().exames || [])] }
  pararDocs?.()
  pararDocs = onSnapshot(query(collection(db, 'saude', a.id, 'documentos'), orderBy('enviadoEm', 'desc')), (snap) => {
    documentos.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  })
}
function fechar() {
  pararDocs?.()
  pararDocs = null
  aluno.value = null
}

function adicionarExame() {
  clinico.value.exames.push({ nome: '', data: '', resultado: '' })
}

async function salvar() {
  const a = aluno.value
  const ok = await gravar(
    () =>
      Promise.all([
        setDoc(doc(db, 'turmas', turma.turmaId, 'aptidaoStatus', a.id), {
          apto: form.value.apto,
          validade: tsFimDoDia(form.value.validade),
          atualizadoPor: auth.uid,
          atualizadoPorNome: auth.nome,
          atualizadoEm: serverTimestamp()
        }),
        setDoc(
          doc(db, 'saude', a.id),
          {
            alunoId: a.id,
            turmaId: turma.turmaId,
            alunoNome: a.nome,
            observacoes: clinico.value.observacoes.trim(),
            exames: clinico.value.exames.filter((e) => e.nome.trim()),
            atualizadoPor: auth.uid,
            atualizadoEm: serverTimestamp()
          },
          { merge: true }
        )
      ]),
    { sucesso: 'Aptidão atualizada.' }
  )
  if (ok) fechar()
}

async function enviarArquivo(e) {
  const arquivo = e.target.files?.[0]
  e.target.value = ''
  if (!arquivo) return
  if (arquivo.size > 10 * 1024 * 1024) {
    ui.avisar('O arquivo precisa ter até 10 MB.', 'erro')
    return
  }
  enviando.value = true
  try {
    // O servidor guarda o arquivo em pasta protegida e devolve o caminho
    const { caminho } = await enviarParaApi('enviarArquivo', arquivo, { alunoId: aluno.value.id })
    await addDoc(collection(db, 'saude', aluno.value.id, 'documentos'), {
      nome: arquivo.name,
      caminho,
      tipo: arquivo.type,
      tamanho: arquivo.size,
      enviadoPor: auth.uid,
      enviadoPorNome: auth.nome,
      enviadoEm: serverTimestamp()
    })
    ui.avisar('Documento anexado.')
  } catch (err) {
    ui.avisar(traduzirErro(err), 'erro')
  } finally {
    enviando.value = false
  }
}

async function abrirArquivo(d) {
  try {
    const url = URL.createObjectURL(await baixar('baixarArquivo', { caminho: d.caminho }))
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } catch (err) {
    ui.avisar(traduzirErro(err), 'erro')
  }
}

async function removerArquivo(d) {
  if (!confirm(`Remover o documento ${d.nome}?`)) return
  try {
    await chamar('apagarArquivo', { caminho: d.caminho }).catch(() => {})
    await deleteDoc(doc(db, 'saude', aluno.value.id, 'documentos', d.id))
  } catch (err) {
    ui.avisar(traduzirErro(err), 'erro')
  }
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Aptidão médica</h1>
        <p>
          A equipe do curso vê apenas se o aluno está apto e até quando. Observações clínicas, exames e documentos ficam visíveis somente ao setor de saúde.
        </p>
      </div>
    </div>

    <div class="filtros">
      <div class="segmentado">
        <button :class="{ ativo: filtro === 'todos' }" @click="filtro = 'todos'">Todos</button>
        <button :class="{ ativo: filtro === 'pendencias' }" @click="filtro = 'pendencias'">Com pendência</button>
      </div>
    </div>

    <section class="painel sem-padding">
      <div class="rolagem">
        <table class="tabela">
          <thead><tr><th>Nº</th><th>Aluno</th><th>RE</th><th>Situação</th><th>Atualizado por</th><th></th></tr></thead>
          <tbody>
            <tr v-for="a in lista" :key="a.id" class="clicavel" @click="abrir(a)">
              <td class="num">{{ a.numero }}</td>
              <td><strong>{{ nomeAluno(a) }}</strong><div class="sutil">{{ a.nome }}</div></td>
              <td class="num">{{ a.re }}</td>
              <td><SeloAptidao :aptidao="turma.aptidoes[a.id]" /></td>
              <td class="sutil">
                {{ turma.aptidoes[a.id]?.atualizadoPorNome || '—' }}
                <div v-if="turma.aptidoes[a.id]">{{ fmtTs(turma.aptidoes[a.id].atualizadoEm) }}</div>
              </td>
              <td class="direita"><button class="btn btn-p">Atualizar</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <JanelaModal :aberto="Boolean(aluno)" :titulo="aluno ? `Aptidão de ${nomeAluno(aluno)}` : ''" largura="760px" @fechar="fechar">
      <form id="form-saude" @submit.prevent="salvar">
        <fieldset>
          <legend>Parecer (visível à equipe)</legend>
          <div class="grade-form">
            <div class="campo">
              <span>Situação</span>
              <div class="segmentado">
                <button type="button" :class="{ ativo: form.apto }" @click="form.apto = true">Apto</button>
                <button type="button" :class="{ ativo: !form.apto }" @click="form.apto = false">Inapto</button>
              </div>
            </div>
            <label class="campo">
              <span>Válido até <b class="obrig">*</b></span>
              <input v-model="form.validade" type="date" required />
            </label>
          </div>
          <p v-if="!form.apto" class="aviso bloqueio" style="margin: 1rem 0 0">
            Enquanto inapto, o sistema bloqueia o registro de mergulhos para este aluno.
          </p>
        </fieldset>

        <fieldset style="margin-top: 1rem">
          <legend>Dados clínicos (somente saúde)</legend>
          <label class="campo">
            <span>Observações clínicas</span>
            <textarea v-model="clinico.observacoes" rows="3"></textarea>
          </label>

          <h3 style="margin: 1rem 0 0.5rem">Exames</h3>
          <div v-for="(e, i) in clinico.exames" :key="i" class="exame">
            <input v-model="e.nome" placeholder="Exame (ex.: audiometria)" />
            <input v-model="e.data" type="date" />
            <input v-model="e.resultado" placeholder="Resultado" />
            <button type="button" class="btn btn-sutil" aria-label="Remover exame" @click="clinico.exames.splice(i, 1)">Remover</button>
          </div>
          <button type="button" class="btn btn-p" @click="adicionarExame">Adicionar exame</button>

          <h3 style="margin: 1.25rem 0 0.5rem">Documentos</h3>
          <ul class="documentos">
            <li v-for="d in documentos" :key="d.id">
              <button type="button" class="btn btn-sutil btn-p" @click="abrirArquivo(d)">{{ d.nome }}</button>
              <small class="sutil">{{ fmtTs(d.enviadoEm) }}</small>
              <button type="button" class="btn btn-sutil btn-p" style="color: var(--vermelho)" @click="removerArquivo(d)">Remover</button>
            </li>
            <li v-if="!documentos.length" class="sutil">Nenhum documento anexado.</li>
          </ul>
          <label class="btn btn-p" :class="{ desabilitado: enviando }">
            {{ enviando ? 'Enviando…' : 'Anexar PDF ou imagem' }}
            <input type="file" accept="application/pdf,image/*" hidden :disabled="enviando" @change="enviarArquivo" />
          </label>
        </fieldset>
      </form>
      <template #rodape>
        <button class="btn" @click="fechar">Cancelar</button>
        <button class="btn btn-primario" form="form-saude">Salvar aptidão</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.exame { display: grid; grid-template-columns: 2fr 1fr 2fr auto; gap: 0.5rem; margin-bottom: 0.5rem; }
.documentos { list-style: none; padding: 0; margin: 0 0 0.75rem; }
.documentos li { display: flex; align-items: center; gap: 0.75rem; padding: 0.25rem 0; }
.desabilitado { opacity: 0.6; pointer-events: none; }
@media (max-width: 640px) { .exame { grid-template-columns: 1fr 1fr; } }
</style>
