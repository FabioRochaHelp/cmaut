<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { nomeAluno } from '@/utils/nomes'
import SeloAptidao from '@/components/SeloAptidao.vue'
import AlunoFormulario from '@/components/AlunoFormulario.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const router = useRouter()
const busca = ref('')
const situacao = ref('ativo')
const formAberto = ref(false)

const lista = computed(() => {
  const termo = busca.value.trim().toLowerCase()
  return turma.alunos
    .filter((a) => situacao.value === 'todos' || (a.situacao || 'ativo') === situacao.value)
    .filter((a) => !termo || `${a.nome} ${a.nomeGuerra} ${a.re} ${a.opm}`.toLowerCase().includes(termo))
    .sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999))
})

function faseAtual(a) {
  const r = a.resumoProgressao
  if (!r) return '—'
  if (r.concluido) return 'Curso concluído'
  const f = turma.fase(r.faseAtual)
  return f?.nome || '—'
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Alunos</h1>
        <p>{{ turma.alunosAtivos.length }} ativos de {{ turma.alunos.length }} matriculados.</p>
      </div>
      <button v-if="auth.pode('coordenador')" class="btn btn-primario" @click="formAberto = true">Cadastrar aluno</button>
    </div>

    <div class="filtros">
      <input v-model="busca" type="search" placeholder="Buscar por nome, RE ou OPM" />
      <div class="segmentado" role="group" aria-label="Situação">
        <button :class="{ ativo: situacao === 'ativo' }" @click="situacao = 'ativo'">Ativos</button>
        <button :class="{ ativo: situacao === 'desligado' }" @click="situacao = 'desligado'">Desligados</button>
        <button :class="{ ativo: situacao === 'todos' }" @click="situacao = 'todos'">Todos</button>
      </div>
    </div>

    <section class="painel sem-padding">
      <EstadoVazio v-if="!lista.length" titulo="Nenhum aluno encontrado" :texto="busca ? 'Tente outro termo de busca.' : ''" />
      <div v-else class="rolagem">
        <table class="tabela">
          <thead>
            <tr>
              <th>Nº</th>
              <th>Aluno</th>
              <th>RE</th>
              <th>OPM</th>
              <th>Aptidão</th>
              <th>Fase atual</th>
              <th class="direita">Mergulhos</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in lista" :key="a.id" class="clicavel" @click="router.push(`/alunos/${a.id}`)">
              <td class="num">{{ a.numero || '—' }}</td>
              <td>
                <strong>{{ nomeAluno(a) }}</strong>
                <div class="sutil" style="font-size: 0.85rem">{{ a.nome }}</div>
              </td>
              <td class="num">{{ a.re }}</td>
              <td>{{ a.opm || '—' }}</td>
              <td>
                <span v-if="a.situacao === 'desligado'" class="selo bloqueio">Desligado</span>
                <SeloAptidao v-else :aptidao="turma.aptidoes[a.id]" curto />
              </td>
              <td>{{ faseAtual(a) }}</td>
              <td class="direita num">{{ a.resumoProgressao?.totais?.mergulhos ?? 0 }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AlunoFormulario :aberto="formAberto" @fechar="formAberto = false" />
  </div>
</template>
