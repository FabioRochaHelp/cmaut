<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useTurmaStore } from '@/stores/turma'
import { useConexao } from '@/composables/conexao'
import { PERFIS } from '@/utils/constantes'
import Icone from './Icone.vue'
import TrocaSenha from './TrocaSenha.vue'

const auth = useAuthStore()
const turma = useTurmaStore()
const route = useRoute()
const { online } = useConexao()
const menuAberto = ref(false)
const trocandoSenha = ref(false)

onMounted(() => turma.iniciar())
watch(() => route.fullPath, () => (menuAberto.value = false))

const OPERACAO = ['coordenador', 'instrutor', 'monitor']
const LEITURA = [...OPERACAO, 'comando']

const ITENS = [
  { para: '/painel', rotulo: 'Painel da turma', icone: 'painel', perfis: LEITURA, rapido: true },
  { para: '/alunos', rotulo: 'Alunos', icone: 'alunos', perfis: LEITURA },
  { para: '/chamada', rotulo: 'Chamada', icone: 'chamada', perfis: OPERACAO, rapido: true },
  { para: '/mergulhos', rotulo: 'Logbook de mergulhos', curto: 'Mergulhos', icone: 'mergulho', perfis: LEITURA, rapido: true },
  { para: '/avaliacoes', rotulo: 'Avaliações', icone: 'avaliacao', perfis: LEITURA, rapido: true },
  { para: '/notas', rotulo: 'Quadro de notas', icone: 'notas', perfis: LEITURA },
  { para: '/qts', rotulo: 'Quadro semanal (QTS)', icone: 'calendario', perfis: LEITURA },
  { para: '/curriculo', rotulo: 'Currículo', icone: 'curriculo', perfis: LEITURA },
  { para: '/docentes', rotulo: 'Corpo docente', icone: 'docentes', perfis: LEITURA },
  { para: '/cangas', rotulo: 'Cangas e missões', icone: 'duplas', perfis: LEITURA },
  { para: '/enxoval', rotulo: 'Enxoval', icone: 'enxoval', perfis: LEITURA },
  { para: '/ocorrencias', rotulo: 'Ocorrências', icone: 'ocorrencia', perfis: LEITURA },
  { para: '/saude', rotulo: 'Aptidão médica', icone: 'saude', perfis: ['saude'], rapido: true },
  { para: '/minha-evolucao', rotulo: 'Minha evolução', icone: 'evolucao', perfis: ['aluno'], rapido: true },
  { para: '/avaliacao-docente', rotulo: 'Avaliação docente', icone: 'estrela', perfis: ['aluno'], rapido: true },
  { grupo: 'Coordenação', perfis: ['coordenador', 'comando'] },
  { para: '/conclusao', rotulo: 'Conclusão (ata)', icone: 'diploma', perfis: ['coordenador', 'comando'] },
  { para: '/avaliacao-docente/resultados', rotulo: 'Avaliação docente', icone: 'estrela', perfis: ['coordenador', 'comando'] },
  { para: '/turmas', rotulo: 'Turmas', icone: 'turmas', perfis: ['coordenador'] },
  { para: '/configuracao', rotulo: 'Fases e critérios', icone: 'config', perfis: ['coordenador'] },
  { para: '/usuarios', rotulo: 'Usuários e equipe', icone: 'usuarios', perfis: ['coordenador'] },
  { para: '/auditoria', rotulo: 'Auditoria', icone: 'auditoria', perfis: ['coordenador', 'comando'] }
]

const itens = computed(() => ITENS.filter((i) => i.perfis.includes(auth.perfil)))
const rapidos = computed(() => itens.value.filter((i) => i.rapido).slice(0, 4))
const periodo = computed(() => {
  const t = turma.turma
  if (!t?.inicio) return ''
  const f = (iso) => iso.split('-').reverse().join('/')
  return t.fim ? `${f(t.inicio)} a ${f(t.fim)}` : `Início ${f(t.inicio)}`
})
</script>

<template>
  <div class="shell">
    <aside class="lateral" :class="{ aberta: menuAberto }">
      <div class="marca">
        <img src="/logo.png" alt="Insígnia de mergulhador do Corpo de Bombeiros" width="150" height="67" />
        <div>
          <strong>Mergulho Autônomo</strong>
          <span>14º Grupamento de Bombeiros</span>
        </div>
      </div>

      <nav aria-label="Principal">
        <template v-for="i in itens" :key="i.para || i.grupo">
          <div v-if="i.grupo" class="grupo">{{ i.grupo }}</div>
          <RouterLink v-else :to="i.para" class="link">
            <Icone :nome="i.icone" />
            <span>{{ i.rotulo }}</span>
          </RouterLink>
        </template>
      </nav>

      <div class="usuario">
        <div>
          <strong>{{ auth.nome }}</strong>
          <span>{{ PERFIS[auth.perfil] }}</span>
          <button type="button" class="link-senha" @click="trocandoSenha = true">Alterar senha</button>
        </div>
        <button type="button" class="btn-sair" title="Sair" @click="auth.sair()">
          <Icone nome="sair" />
          <span class="sr">Sair</span>
        </button>
      </div>
    </aside>
    <div v-if="menuAberto" class="cortina" @click="menuAberto = false"></div>

    <div class="principal">
      <header class="topo">
        <button type="button" class="btn btn-sutil menu" aria-label="Abrir menu" @click="menuAberto = true">
          <Icone nome="menu" :tamanho="22" />
        </button>

        <div class="turma-atual">
          <select
            v-if="turma.turmas.length > 1"
            :value="turma.turmaId"
            aria-label="Turma"
            @change="turma.selecionar($event.target.value)"
          >
            <option v-for="t in turma.turmas" :key="t.id" :value="t.id">{{ t.nome }}</option>
          </select>
          <strong v-else>{{ turma.turma?.nome || 'Nenhuma turma' }}</strong>
          <span v-if="periodo">{{ periodo }}</span>
        </div>

        <div v-if="!online" class="offline" role="status">
          <Icone nome="offline" :tamanho="18" />
          <span>Sem conexão. Os registros ficam no aparelho e serão enviados depois.</span>
        </div>
      </header>

      <main>
        <RouterView v-if="turma.turmaId || route.meta.semTurma" />
        <div v-else class="pagina">
          <div class="painel vazio">
            <strong>Nenhuma turma disponível</strong>
            <span v-if="auth.pode('coordenador')">Crie a primeira turma do curso para começar.</span>
            <span v-else>Peça à coordenação do curso para incluir você na equipe de uma turma.</span>
            <div v-if="auth.pode('coordenador')">
              <RouterLink to="/turmas" class="btn btn-primario">Criar turma</RouterLink>
            </div>
          </div>
        </div>
      </main>
    </div>

    <nav class="inferior" aria-label="Atalhos">
      <RouterLink v-for="i in rapidos" :key="i.para" :to="i.para">
        <Icone :nome="i.icone" :tamanho="22" />
        <span>{{ i.curto || i.rotulo.split(' ')[0] }}</span>
      </RouterLink>
    </nav>
    <TrocaSenha :aberto="trocandoSenha || auth.deveTrocarSenha" :obrigatoria="auth.deveTrocarSenha" @fechar="trocandoSenha = false" />
  </div>
</template>

<style scoped>
.link-senha { appearance: none; border: 0; background: none; padding: 0; color: #9fb7c2; font: inherit; font-size: 0.8rem; text-decoration: underline; cursor: pointer; display: block; }
.shell { display: flex; min-height: 100vh; }

.lateral {
  position: sticky; top: 0; height: 100vh;
  width: 256px; flex: 0 0 256px;
  display: flex; flex-direction: column;
  background: var(--abismo); color: #d9e6ec;
  border-top: 5px solid var(--vermelho);
}
.marca { display: flex; flex-direction: column; gap: 0.6rem; align-items: flex-start; padding: 1.1rem 1.1rem 1.25rem; }
.marca img { width: 150px; height: auto; }
.marca strong { display: block; font-family: var(--fonte-titulo); font-size: 1.3rem; color: #fff; font-weight: 600; line-height: 1.1; }
.marca span { font-size: 0.8rem; color: #9fb7c2; }
nav { flex: 1; overflow-y: auto; padding: 0 0.6rem; }
.grupo { font-size: 0.78rem; color: #7f9ba8; padding: 1.1rem 0.6rem 0.35rem; }
.link {
  display: flex; align-items: center; gap: 0.7rem;
  padding: 0.6rem 0.65rem; border-radius: var(--raio-p);
  color: #d9e6ec; text-decoration: none; font-weight: 500; font-size: 0.95rem;
}
.link:hover { background: var(--abismo-2); }
.link.router-link-active { background: #fff; color: var(--abismo); }
.usuario {
  display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
  padding: 0.9rem 1.1rem; border-top: 1px solid #24495c; font-size: 0.88rem;
}
.usuario strong { display: block; color: #fff; font-weight: 600; }
.usuario span { color: #9fb7c2; }
.btn-sair { background: none; border: 0; color: #d9e6ec; cursor: pointer; padding: 0.4rem; border-radius: var(--raio-p); }
.btn-sair:hover { background: var(--abismo-2); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }

.principal { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.topo {
  position: sticky; top: 0; z-index: 20;
  display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem;
  padding: 0.65rem clamp(1rem, 3vw, 2.25rem);
  background: rgba(238, 243, 245, 0.94); backdrop-filter: blur(6px);
  border-bottom: 1px solid var(--linha);
}
.menu { display: none; }
.turma-atual { display: flex; align-items: baseline; gap: 0.75rem; flex-wrap: wrap; }
.turma-atual strong { font-family: var(--fonte-titulo); font-size: 1.2rem; font-weight: 600; }
.turma-atual select { width: auto; font-weight: 600; }
.turma-atual span { font-size: 0.88rem; color: var(--texto-2); }
.offline {
  display: flex; align-items: center; gap: 0.5rem;
  background: var(--ambar-fundo); color: #7a5500; border-radius: var(--raio-p);
  padding: 0.35rem 0.7rem; font-size: 0.85rem; font-weight: 500;
}

.inferior { display: none; }
.cortina { display: none; }

@media (max-width: 900px) {
  .lateral {
    position: fixed; z-index: 60; left: 0; top: 0; bottom: 0; height: 100dvh;
    transform: translateX(-100%); transition: transform 0.2s ease;
  }
  .lateral.aberta { transform: none; }
  .cortina { display: block; position: fixed; inset: 0; z-index: 50; background: rgba(14, 42, 56, 0.45); }
  .menu { display: inline-flex; }
  .inferior {
    display: flex; position: fixed; z-index: 30; left: 0; right: 0; bottom: 0;
    background: var(--superficie); border-top: 1px solid var(--linha);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .inferior a {
    flex: 1; display: flex; flex-direction: column; align-items: center; gap: 0.15rem;
    padding: 0.5rem 0.25rem 0.45rem; font-size: 0.75rem; font-weight: 500;
    color: var(--texto-2); text-decoration: none;
  }
  .inferior a.router-link-active { color: var(--abismo); box-shadow: inset 0 3px 0 var(--vermelho); }
}
@media print { .lateral, .topo, .inferior { display: none; } }
</style>
