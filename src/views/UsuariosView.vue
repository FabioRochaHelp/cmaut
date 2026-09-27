<script setup>
import { computed, ref } from 'vue'
import { collection, db, orderBy, query } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { useColecao } from '@/composables/firestore'
import { PERFIS } from '@/utils/constantes'
import { traduzirErro } from '@/utils/erros'
import { nomeAluno } from '@/utils/nomes'
import { criarUsuario, definirAtivo, redefinirSenha, vincularEquipe } from '@/utils/usuarios'
import JanelaModal from '@/components/JanelaModal.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const ui = useUiStore()

const { itens: usuarios } = useColecao(() => query(collection(db, 'usuarios'), orderBy('nome')))
const filtroPerfil = ref('')
const lista = computed(() => usuarios.value.filter((u) => !filtroPerfil.value || u.role === filtroPerfil.value))
const nomeTurma = (id) => turma.turmas.find((t) => t.id === id)?.nome || id

const aberto = ref(false)
const form = ref({})
const enviando = ref(false)
const alunosSemAcesso = computed(() => turma.alunosAtivos.filter((a) => !a.uid))

function gerarSenha() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => c[n % c.length]).join('')
}
function abrir() {
  form.value = { role: 'instrutor', nome: '', email: '', senha: gerarSenha(), turmaId: turma.turmaId || '', alunoId: '' }
  aberto.value = true
}
function aoEscolherAluno() {
  const a = turma.aluno(form.value.alunoId)
  if (a) {
    form.value.nome = a.nome
    form.value.email = a.email || form.value.email
  }
}

async function executar(acao, sucesso) {
  enviando.value = true
  try {
    await acao()
    if (sucesso) ui.avisar(sucesso)
    return true
  } catch (e) {
    ui.avisar(traduzirErro(e), 'erro')
    return false
  } finally {
    enviando.value = false
  }
}

async function criar() {
  const f = form.value
  const ok = await executar(
    () =>
      criarUsuario({
        nome: f.nome,
        email: f.email,
        senha: f.senha,
        role: f.role,
        turmaId: ['instrutor', 'monitor', 'aluno'].includes(f.role) ? f.turmaId : null,
        alunoId: f.role === 'aluno' ? f.alunoId : null
      }),
    'Usuário criado. Envie o e-mail e a senha provisória por um canal seguro.'
  )
  if (ok) aberto.value = false
}

function vincular(u) {
  return executar(() => vincularEquipe(u, turma.turmaId), `${u.nome} incluído na equipe da turma.`)
}
function alternarAtivo(u) {
  const ativo = u.ativo === false
  if (!ativo && !confirm(`Desativar o acesso de ${u.nome}?`)) return
  return executar(() => definirAtivo(u, ativo), ativo ? 'Acesso reativado.' : 'Acesso desativado.')
}

// Senha provisória: a pessoa é obrigada a trocá-la no próximo acesso
const senhaNova = ref(null) // { usuario, senha }
function abrirRedefinicao(u) {
  senhaNova.value = { usuario: u, senha: gerarSenha(), feito: false }
}
async function confirmarRedefinicao() {
  const { usuario, senha } = senhaNova.value
  const ok = await executar(() => redefinirSenha(usuario, senha), 'Senha provisória definida.')
  if (ok) senhaNova.value = { ...senhaNova.value, feito: true }
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Usuários e equipe</h1>
        <p>Crie o acesso de cada pessoa com o perfil adequado. Instrutores e monitores só enxergam as turmas em que estão na equipe.</p>
      </div>
      <button class="btn btn-primario" @click="abrir">Novo usuário</button>
    </div>

    <div class="filtros">
      <select v-model="filtroPerfil" aria-label="Perfil">
        <option value="">Todos os perfis</option>
        <option v-for="(r, k) in PERFIS" :key="k" :value="k">{{ r }}</option>
      </select>
    </div>

    <section class="painel sem-padding">
      <div class="rolagem">
        <table class="tabela">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Turmas</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            <tr v-for="u in lista" :key="u.id">
              <td><strong>{{ u.nome }}</strong></td>
              <td>{{ u.email }}</td>
              <td>{{ PERFIS[u.role] }}</td>
              <td>
                <span v-if="['coordenador', 'comando', 'saude'].includes(u.role)" class="sutil">Todas</span>
                <span v-else>{{ (u.turmas || []).map(nomeTurma).join(', ') || '—' }}</span>
              </td>
              <td><span class="selo" :class="u.ativo === false ? 'bloqueio' : 'ok'">{{ u.ativo === false ? 'Desativado' : 'Ativo' }}</span></td>
              <td class="direita">
                <div class="acoes" style="justify-content: flex-end; flex-wrap: nowrap">
                  <button
                    v-if="['instrutor', 'monitor'].includes(u.role) && turma.turmaId && !(u.turmas || []).includes(turma.turmaId)"
                    class="btn btn-p"
                    :disabled="enviando"
                    @click="vincular(u)"
                  >
                    Incluir na turma atual
                  </button>
                  <button v-if="u.id !== auth.uid" class="btn btn-sutil btn-p" :disabled="enviando" @click="abrirRedefinicao(u)">
                    Redefinir senha
                  </button>
                  <button v-if="u.id !== auth.uid" class="btn btn-sutil btn-p" :disabled="enviando" @click="alternarAtivo(u)">
                    {{ u.ativo === false ? 'Reativar' : 'Desativar' }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <JanelaModal :aberto="aberto" titulo="Novo usuário" largura="680px" @fechar="aberto = false">
      <form id="form-usuario" class="grade-form" @submit.prevent="criar">
        <label class="campo inteiro">
          <span>Perfil <b class="obrig">*</b></span>
          <select v-model="form.role" required>
            <option v-for="(r, k) in PERFIS" :key="k" :value="k">{{ r }}</option>
          </select>
          <small v-if="form.role === 'comando'">Leitura de painéis e relatórios de todas as turmas.</small>
          <small v-else-if="form.role === 'saude'">Registra aptidão médica e é o único perfil com acesso aos dados clínicos.</small>
          <small v-else-if="form.role === 'monitor'">Faz chamada e registra mergulhos (que ficam pendentes de validação).</small>
          <small v-else-if="form.role === 'instrutor'">Valida mergulhos e lança avaliações nas turmas em que está na equipe.</small>
        </label>
        <label v-if="['instrutor', 'monitor', 'aluno'].includes(form.role)" class="campo inteiro">
          <span>Turma <b class="obrig">*</b></span>
          <select v-model="form.turmaId" required>
            <option v-for="t in turma.turmas" :key="t.id" :value="t.id">{{ t.nome }}</option>
          </select>
        </label>
        <label v-if="form.role === 'aluno'" class="campo inteiro">
          <span>Aluno <b class="obrig">*</b></span>
          <select v-model="form.alunoId" required @change="aoEscolherAluno">
            <option value="" disabled>Selecione</option>
            <option v-for="a in alunosSemAcesso" :key="a.id" :value="a.id">{{ a.numero }} {{ nomeAluno(a) }}</option>
          </select>
          <small v-if="form.turmaId !== turma.turmaId">A lista mostra os alunos da turma selecionada no topo.</small>
        </label>
        <label class="campo inteiro"><span>Nome completo <b class="obrig">*</b></span><input v-model="form.nome" required /></label>
        <label class="campo inteiro"><span>E-mail <b class="obrig">*</b></span><input v-model="form.email" type="email" required /></label>
        <label class="campo inteiro">
          <span>Senha provisória <b class="obrig">*</b></span>
          <div class="acoes" style="flex-wrap: nowrap">
            <input v-model="form.senha" required minlength="8" class="num" />
            <button type="button" class="btn" @click="form.senha = gerarSenha()">Gerar outra</button>
          </div>
          <small>No primeiro acesso o sistema obriga a pessoa a criar uma senha própria.</small>
        </label>
      </form>
      <template #rodape>
        <button class="btn" @click="aberto = false">Cancelar</button>
        <button class="btn btn-primario" form="form-usuario" :disabled="enviando">{{ enviando ? 'Criando…' : 'Criar usuário' }}</button>
      </template>
    </JanelaModal>

    <JanelaModal :aberto="Boolean(senhaNova)" titulo="Redefinir senha" @fechar="senhaNova = null">
      <template v-if="senhaNova">
        <p>
          Nova senha provisória de <strong>{{ senhaNova.usuario.nome }}</strong> ({{ senhaNova.usuario.email }}).
          As sessões abertas da pessoa são encerradas e ela precisa criar uma senha própria no próximo acesso.
        </p>
        <div class="acoes" style="flex-wrap: nowrap">
          <input v-model="senhaNova.senha" class="num" minlength="8" :readonly="senhaNova.feito" aria-label="Senha provisória" />
          <button v-if="!senhaNova.feito" type="button" class="btn" @click="senhaNova.senha = gerarSenha()">Gerar outra</button>
        </div>
        <p v-if="senhaNova.feito" class="aviso ok-aviso">Senha definida. Envie-a à pessoa por um canal seguro.</p>
      </template>
      <template #rodape>
        <button class="btn" @click="senhaNova = null">{{ senhaNova?.feito ? 'Fechar' : 'Cancelar' }}</button>
        <button v-if="!senhaNova?.feito" class="btn btn-primario" :disabled="enviando" @click="confirmarRedefinicao">Definir senha</button>
      </template>
    </JanelaModal>
  </div>
</template>

<style scoped>
.ok-aviso { margin-top: 0.75rem; background: var(--verde-fundo); color: var(--verde); }
</style>
