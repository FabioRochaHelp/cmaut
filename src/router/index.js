import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import LayoutApp from '@/components/LayoutApp.vue'

const OPERACAO = ['coordenador', 'instrutor', 'monitor']
const LEITURA = [...OPERACAO, 'comando']

export function paginaInicial(perfil) {
  if (perfil === 'aluno') return '/minha-evolucao'
  if (perfil === 'saude') return '/saude'
  if (LEITURA.includes(perfil)) return '/painel'
  return '/sem-perfil'
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { publica: true } },
    { path: '/sem-perfil', name: 'sem-perfil', component: () => import('@/views/SemPerfilView.vue') },
    {
      path: '/',
      component: LayoutApp,
      children: [
        { path: '', name: 'inicio', redirect: () => paginaInicial(useAuthStore().perfil) },
        { path: 'painel', component: () => import('@/views/PainelView.vue'), meta: { perfis: LEITURA } },
        { path: 'alunos', component: () => import('@/views/AlunosView.vue'), meta: { perfis: LEITURA } },
        { path: 'alunos/:id', component: () => import('@/views/AlunoView.vue'), meta: { perfis: LEITURA }, props: true },
        { path: 'chamada', component: () => import('@/views/ChamadaView.vue'), meta: { perfis: OPERACAO } },
        { path: 'mergulhos', component: () => import('@/views/MergulhosView.vue'), meta: { perfis: LEITURA } },
        { path: 'avaliacoes', component: () => import('@/views/AvaliacoesView.vue'), meta: { perfis: LEITURA } },
        { path: 'notas', component: () => import('@/views/NotasView.vue'), meta: { perfis: LEITURA } },
        { path: 'qts', component: () => import('@/views/QtsView.vue'), meta: { perfis: LEITURA } },
        { path: 'curriculo', component: () => import('@/views/CurriculoView.vue'), meta: { perfis: LEITURA } },
        { path: 'docentes', component: () => import('@/views/DocentesView.vue'), meta: { perfis: LEITURA } },
        { path: 'cangas', component: () => import('@/views/CangasView.vue'), meta: { perfis: LEITURA } },
        { path: 'enxoval', component: () => import('@/views/EnxovalView.vue'), meta: { perfis: LEITURA } },
        { path: 'conclusao', component: () => import('@/views/ConclusaoView.vue'), meta: { perfis: ['coordenador', 'comando'] } },
        { path: 'avaliacao-docente', component: () => import('@/views/QuestionarioView.vue'), meta: { perfis: ['aluno'] } },
        {
          path: 'avaliacao-docente/resultados',
          component: () => import('@/views/QuestionarioResultadosView.vue'),
          meta: { perfis: ['coordenador', 'comando'] }
        },
        { path: 'ocorrencias', component: () => import('@/views/OcorrenciasView.vue'), meta: { perfis: LEITURA } },
        { path: 'saude', component: () => import('@/views/SaudeView.vue'), meta: { perfis: ['saude'] } },
        { path: 'minha-evolucao', component: () => import('@/views/MinhaEvolucaoView.vue'), meta: { perfis: ['aluno'] } },
        { path: 'turmas', component: () => import('@/views/TurmasView.vue'), meta: { perfis: ['coordenador'], semTurma: true } },
        { path: 'configuracao', component: () => import('@/views/ConfiguracaoView.vue'), meta: { perfis: ['coordenador'] } },
        { path: 'usuarios', component: () => import('@/views/UsuariosView.vue'), meta: { perfis: ['coordenador'], semTurma: true } },
        { path: 'auditoria', component: () => import('@/views/AuditoriaView.vue'), meta: { perfis: ['coordenador', 'comando'] } }
      ]
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ],
  scrollBehavior: () => ({ top: 0 })
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.meta.publica) return auth.usuario ? paginaInicial(auth.perfil) : true
  if (!auth.usuario) return { name: 'login', query: to.fullPath !== '/' ? { voltar: to.fullPath } : {} }
  if (to.name === 'sem-perfil') return auth.perfil ? paginaInicial(auth.perfil) : true
  if (!auth.perfil) return { name: 'sem-perfil' }
  if (to.meta.perfis && !to.meta.perfis.includes(auth.perfil)) return paginaInicial(auth.perfil)
  return true
})

export default router
