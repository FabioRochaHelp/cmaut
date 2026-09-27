<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { collection, db, query, where } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { situacaoAptidao } from '@/utils/aptidao'
import { resumoCriterios, corEscura } from '@/utils/fases'
import { nomeAluno } from '@/utils/nomes'
import { fmtMinutos } from '@/utils/datas'
import { situacaoFrequencia } from '../../calculo/progressao.js'
import { LIMITES_PELOTAO } from '@/utils/constantes'
import TanqueFase from '@/components/TanqueFase.vue'
import SeloAptidao from '@/components/SeloAptidao.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const router = useRouter()
const busca = ref('')

const { itens: pendentes } = useColecao(() =>
  turma.turmaId
    ? query(collection(db, 'turmas', turma.turmaId, 'mergulhos'), where('status', '==', 'pendente'))
    : null
)

const alunos = computed(() => {
  const termo = busca.value.trim().toLowerCase()
  return turma.alunosAtivos
    .filter((a) => !termo || `${a.nome} ${a.nomeGuerra} ${a.re} ${a.numero}`.toLowerCase().includes(termo))
    .sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999) || a.nome.localeCompare(b.nome))
})

// Com currículo, a frequência é em horas-aula (mínimo de 75% da carga do curso);
// turmas antigas continuam com o limite de faltas por atividade
const limiteFaltas = computed(() => Number(turma.turma?.limiteFaltas) || 0)
const porHoras = computed(() => Boolean(turma.curriculo))
const freqHoras = (a) => situacaoFrequencia(a.resumoProgressao?.frequencia, turma.curriculo?.cargaTotal)

const indicadores = computed(() => {
  const ativos = turma.alunosAtivos
  const soma = (fn) => ativos.reduce((s, a) => s + (fn(a) || 0), 0)
  const ultima = turma.fases[turma.fases.length - 1]
  return {
    ativos: ativos.length,
    desligados: turma.alunos.length - ativos.length,
    mergulhos: soma((a) => a.resumoProgressao?.totais?.mergulhos),
    minutos: soma((a) => a.resumoProgressao?.totais?.minutosFundo),
    pendentes: pendentes.value.length,
    concluintes: ultima ? ativos.filter((a) => a.resumoProgressao?.concluido).length : 0
  }
})

// Alunos por fase atual (quantos estão em cada fase)
const distribuicao = computed(() => {
  const mapa = Object.fromEntries(turma.fases.map((f) => [f.id, 0]))
  for (const a of turma.alunosAtivos) {
    const f = a.resumoProgressao?.faseAtual
    if (f && f in mapa) mapa[f]++
  }
  return mapa
})

// CEP: pelotões de no mínimo 8 e no máximo 16 alunos
const avisoPelotao = computed(() => {
  const n = turma.alunosAtivos.length
  if (!n) return ''
  if (n < LIMITES_PELOTAO.minimo) return `A turma tem ${n} aluno${n > 1 ? 's' : ''} ativo${n > 1 ? 's' : ''}; o CEP prevê pelotões de no mínimo ${LIMITES_PELOTAO.minimo}.`
  if (n > LIMITES_PELOTAO.maximo) return `A turma tem ${n} alunos ativos; o CEP prevê pelotões de no máximo ${LIMITES_PELOTAO.maximo}. Considere dividir em pelotões.`
  return ''
})

const alertas = computed(() => {
  const lista = []
  for (const a of turma.alunosAtivos) {
    const s = situacaoAptidao(turma.aptidoes[a.id])
    if (s.codigo !== 'apto') {
      lista.push({ aluno: a, texto: s.texto, grave: !s.ok })
    }
    if (porHoras.value) {
      const fh = freqHoras(a)
      if (fh.atencao) {
        lista.push({ aluno: a, texto: `${fh.ausencia} h-a de ausência de ${fh.limite} permitidas (75% de frequência)`, grave: fh.excedeu })
      }
      for (const m of turma.materias) {
        const n = a.resumoProgressao?.notas?.materias?.[m.id]
        if (n?.situacao === 'aguardando_vf') lista.push({ aluno: a, texto: `Fará VF em ${m.nome} (média ${n.media.toLocaleString('pt-BR')})`, grave: false })
        if (n?.situacao === 'reprovado') lista.push({ aluno: a, texto: `Reprovado em ${m.nome} (nota final ${n.notaFinal.toLocaleString('pt-BR')})`, grave: true })
      }
      continue
    }
    const faltas = a.resumoProgressao?.frequencia?.faltas || 0
    if (limiteFaltas.value && faltas >= Math.ceil(limiteFaltas.value * 0.75)) {
      lista.push({
        aluno: a,
        texto: `${faltas} falta${faltas > 1 ? 's' : ''} de ${limiteFaltas.value} permitidas`,
        grave: faltas >= limiteFaltas.value
      })
    }
  }
  return lista.sort((x, y) => Number(y.grave) - Number(x.grave))
})

function faltasClasse(a) {
  if (porHoras.value) {
    const fh = freqHoras(a)
    return fh.excedeu ? 'critico' : fh.atencao ? 'atencao' : ''
  }
  const f = a.resumoProgressao?.frequencia?.faltas || 0
  if (!limiteFaltas.value) return ''
  if (f >= limiteFaltas.value) return 'critico'
  if (f >= Math.ceil(limiteFaltas.value * 0.75)) return 'atencao'
  return ''
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Painel da turma</h1>
        <p>Evolução de cada aluno por fase do curso. Toque em um aluno para ver a ficha completa.</p>
      </div>
      <div class="acoes nao-imprimir">
        <RouterLink v-if="indicadores.pendentes && auth.pode('coordenador', 'instrutor')" to="/mergulhos?status=pendente" class="btn">
          Validar {{ indicadores.pendentes }} mergulho{{ indicadores.pendentes > 1 ? 's' : '' }}
        </RouterLink>
      </div>
    </div>

    <p v-if="avisoPelotao" class="aviso atencao">{{ avisoPelotao }}</p>

    <dl class="sonda">
      <div>
        <dt>Alunos ativos</dt>
        <dd class="num">{{ indicadores.ativos }}</dd>
        <small v-if="indicadores.desligados">{{ indicadores.desligados }} desligado{{ indicadores.desligados > 1 ? 's' : '' }}</small>
      </div>
      <div>
        <dt>Mergulhos validados</dt>
        <dd class="num">{{ indicadores.mergulhos }}</dd>
      </div>
      <div>
        <dt>Tempo de fundo acumulado</dt>
        <dd class="num">{{ fmtMinutos(indicadores.minutos) }}</dd>
      </div>
      <div>
        <dt>Aguardando validação</dt>
        <dd class="num" :class="{ destaque: indicadores.pendentes }">{{ indicadores.pendentes }}</dd>
      </div>
      <div>
        <dt>Concluíram o curso</dt>
        <dd class="num">{{ indicadores.concluintes }}</dd>
      </div>
    </dl>

    <div class="duas-colunas">
      <section class="painel sem-padding">
        <header>
          <h2>Progressão por fase</h2>
          <input v-model="busca" type="search" class="busca nao-imprimir" placeholder="Buscar aluno, RE ou número" />
        </header>

        <EstadoVazio
          v-if="!turma.fases.length"
          titulo="As fases do curso ainda não foram configuradas"
          texto="Defina as fases e os critérios de conclusão para acompanhar a evolução."
        >
          <RouterLink v-if="auth.pode('coordenador')" to="/configuracao" class="btn btn-primario">Configurar fases</RouterLink>
        </EstadoVazio>
        <EstadoVazio
          v-else-if="!turma.alunosAtivos.length"
          titulo="Nenhum aluno cadastrado"
          texto="Cadastre os alunos da turma para começar o acompanhamento."
        >
          <RouterLink v-if="auth.pode('coordenador')" to="/alunos" class="btn btn-primario">Cadastrar alunos</RouterLink>
        </EstadoVazio>

        <div v-else class="rolagem">
          <table class="tabela grade">
            <thead>
              <tr>
                <th class="col-aluno">Aluno</th>
                <th>Aptidão</th>
                <th class="centro">{{ porHoras ? 'Ausência (h-a)' : 'Faltas' }}</th>
                <th v-for="f in turma.fases" :key="f.id" class="col-fase" :title="resumoCriterios(f.criterios)">
                  <span class="faixa-fase" :style="{ background: f.cor, color: corEscura(f.cor) ? '#fff' : 'var(--abismo)' }">
                    {{ f.nome }}
                  </span>
                  <small>{{ distribuicao[f.id] || 0 }} nesta fase</small>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in alunos" :key="a.id" class="clicavel" @click="router.push(`/alunos/${a.id}`)">
                <td class="col-aluno">
                  <span v-if="a.numero" class="numero num">{{ a.numero }}</span>
                  <strong>{{ nomeAluno(a) }}</strong>
                  <small class="re">RE {{ a.re || '—' }}</small>
                </td>
                <td><SeloAptidao :aptidao="turma.aptidoes[a.id]" curto /></td>
                <td class="centro num">
                  <span class="faltas" :class="faltasClasse(a)">
                    {{ porHoras ? freqHoras(a).ausencia : a.resumoProgressao?.frequencia?.faltas ?? 0 }}
                  </span>
                </td>
                <td v-for="f in turma.fases" :key="f.id">
                  <TanqueFase :resumo="a.resumoProgressao?.fases?.[f.id]" :cor="f.cor" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <aside class="painel">
        <h2>Atenção</h2>
        <p v-if="!alertas.length" class="sutil">Nenhuma pendência de aptidão, frequência ou notas.</p>
        <ul v-else class="alertas">
          <li v-for="(al, i) in alertas" :key="i" :class="{ grave: al.grave }">
            <RouterLink :to="`/alunos/${al.aluno.id}`">{{ nomeAluno(al.aluno) }}</RouterLink>
            <span>{{ al.texto }}</span>
          </li>
        </ul>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.sonda {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  margin: 0 0 1.25rem;
  background: var(--abismo);
  border-radius: var(--raio);
  color: #fff;
  overflow: hidden;
}
.sonda > div { padding: 0.9rem 1.1rem; border-right: 1px solid #24495c; }
.sonda > div:last-child { border-right: 0; }
.sonda dt { font-size: 0.82rem; color: #9fb7c2; }
.sonda dd { margin: 0.1rem 0 0; font-family: var(--fonte-titulo); font-size: 1.9rem; font-weight: 600; line-height: 1.1; }
.sonda dd.destaque { color: #f2c14e; }
.sonda small { color: #9fb7c2; font-size: 0.8rem; }

.grade th.col-fase { min-width: 8.5rem; vertical-align: bottom; }
.faixa-fase {
  display: block;
  padding: 0.3rem 0.5rem;
  border-radius: var(--raio-p) var(--raio-p) 0 0;
  font-family: var(--fonte-titulo);
  font-size: 0.95rem;
  font-weight: 600;
  white-space: normal;
  line-height: 1.15;
}
.grade th small { display: block; font-weight: 400; color: var(--texto-3); padding: 0.2rem 0.1rem 0; }
.col-aluno { min-width: 13rem; position: sticky; left: 0; background: var(--superficie); z-index: 1; }
.col-aluno strong { font-weight: 600; }
.numero {
  display: inline-block; min-width: 1.8rem; margin-right: 0.4rem;
  font-weight: 600; color: var(--texto-3);
}
.re { display: block; color: var(--texto-3); font-size: 0.8rem; margin-left: 2.2rem; }
.faltas { display: inline-block; min-width: 1.75rem; border-radius: 999px; padding: 0.05rem 0.4rem; }
.faltas.atencao { background: var(--ambar-fundo); color: var(--ambar); font-weight: 600; }
.faltas.critico { background: var(--vermelho); color: #fff; font-weight: 600; }

.alertas { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.5rem; }
.alertas li {
  display: flex; flex-direction: column; gap: 0.1rem;
  padding: 0.55rem 0.75rem; border-left: 3px solid var(--ambar); background: var(--ambar-fundo);
  border-radius: 0 var(--raio-p) var(--raio-p) 0; font-size: 0.9rem;
}
.alertas li.grave { border-color: var(--vermelho); background: var(--vermelho-fundo); }
.alertas a { font-weight: 600; color: var(--texto); }
</style>
