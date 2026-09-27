<script setup>
import { computed } from 'vue'
import { collection, db, doc, updateDoc } from '@/banco'
import { useTurmaStore } from '@/stores/turma'
import { useAuthStore } from '@/stores/auth'
import { useColecao } from '@/composables/firestore'
import { useGravar } from '@/composables/gravar'
import { CEP_2011, rotuloUd } from '@/utils/curriculo'
import { hoje } from '@/utils/datas'
import { atualizarProgressao } from '@/utils/progressao'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Icone from '@/components/Icone.vue'

const turma = useTurmaStore()
const auth = useAuthStore()
const { gravar } = useGravar()

const { itens: atividades } = useColecao(() =>
  turma.turmaId ? collection(db, 'turmas', turma.turmaId, 'atividades') : null
)

// Horas-aula lecionadas: atividades já realizadas (data até hoje)
const realizadas = computed(() => atividades.value.filter((a) => a.data && a.data <= hoje()))
const lecionadaPorAssunto = computed(() => {
  const mapa = {}
  for (const a of realizadas.value) {
    if (a.assuntoId) mapa[a.assuntoId] = (mapa[a.assuntoId] || 0) + (Number(a.tempos) || 0)
  }
  return mapa
})
const somaTipo = (tipo) => realizadas.value.filter((a) => a.tipo === tipo).reduce((s, a) => s + (Number(a.tempos) || 0), 0)

const materias = computed(() =>
  turma.materias.map((m) => {
    const uds = m.uds.map((ud) => {
      const assuntos = ud.assuntos.map((a) => ({ ...a, lecionada: lecionadaPorAssunto.value[a.id] || 0 }))
      return { ...ud, assuntos, lecionada: assuntos.reduce((s, a) => s + a.lecionada, 0) }
    })
    return { ...m, uds, lecionada: uds.reduce((s, u) => s + u.lecionada, 0) }
  })
)

const totais = computed(() => {
  const c = turma.curriculo || {}
  const curricular = materias.value.reduce((s, m) => s + m.lecionada, 0)
  const avaliacao = somaTipo('teste')
  const administracao = somaTipo('administracao')
  return {
    curricular,
    previstaCurricular: materias.value.reduce((s, m) => s + m.ch, 0),
    avaliacao,
    administracao,
    geral: curricular + avaliacao + administracao,
    previstaGeral: c.cargaTotal || 0,
    cargaAvaliacao: c.cargaAvaliacao || 0,
    cargaAdministracao: c.cargaAdministracao || 0
  }
})
const semAssunto = computed(() =>
  realizadas.value.filter((a) => !a.assuntoId && !['teste', 'administracao'].includes(a.tipo)).length
)

const imprimir = () => window.print()
const pct = (feito, previsto) => (previsto ? Math.round((feito / previsto) * 100) : 0)

async function aplicarCurriculo() {
  const ok = await gravar(() => updateDoc(doc(db, 'turmas', turma.turmaId), { curriculo: CEP_2011 }), {
    sucesso: 'Currículo do CEP aplicado à turma.'
  })
  if (ok) atualizarProgressao(turma.turmaId)
}
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Currículo</h1>
        <p>
          Carga horária prevista no CEP e horas-aula já lecionadas, somadas a partir das atividades da chamada. Cada tempo de aula tem 45 minutos.
        </p>
      </div>
      <button v-if="turma.curriculo" class="btn nao-imprimir" @click="imprimir"><Icone nome="imprimir" :tamanho="18" /> Imprimir</button>
    </div>

    <EstadoVazio
      v-if="!turma.curriculo"
      class="painel"
      titulo="Esta turma ainda não tem currículo"
      texto="Aplique o currículo do CEP de Mergulho Autônomo (222 h-a) para controlar a carga horária, a frequência em horas-aula e as notas por matéria."
    >
      <button v-if="auth.pode('coordenador')" class="btn btn-primario" @click="aplicarCurriculo">Aplicar currículo do CEP</button>
    </EstadoVazio>

    <template v-else>
      <dl class="resumo">
        <div>
          <dt>Matérias curriculares</dt>
          <dd class="num">{{ totais.curricular }} <small>de {{ totais.previstaCurricular }} h-a</small></dd>
        </div>
        <div>
          <dt>Avaliações</dt>
          <dd class="num">{{ totais.avaliacao }} <small>de {{ totais.cargaAvaliacao }} h-a</small></dd>
        </div>
        <div>
          <dt>À disposição da administração</dt>
          <dd class="num">{{ totais.administracao }} <small>de {{ totais.cargaAdministracao }} h-a</small></dd>
        </div>
        <div>
          <dt>Total do curso</dt>
          <dd class="num">{{ totais.geral }} <small>de {{ totais.previstaGeral }} h-a ({{ pct(totais.geral, totais.previstaGeral) }}%)</small></dd>
        </div>
      </dl>

      <p v-if="semAssunto" class="aviso atencao nao-imprimir">
        {{ semAssunto }} atividade{{ semAssunto > 1 ? 's' : '' }} já realizada{{ semAssunto > 1 ? 's' : '' }} sem assunto do currículo.
        Indique o assunto na chamada para que as horas entrem na carga lecionada.
      </p>

      <section v-for="m in materias" :key="m.id" class="painel sem-padding">
        <header>
          <div>
            <h2>{{ m.numero }}. {{ m.nome }}</h2>
            <small class="sutil">Verificações: {{ m.verificacoes.join(', ') }} e VF</small>
          </div>
          <strong class="num">{{ m.lecionada }} / {{ m.ch }} h-a</strong>
        </header>
        <div class="rolagem">
          <table class="tabela">
            <thead>
              <tr>
                <th>UD</th><th>Assunto</th><th class="direita">Docentes</th>
                <th class="direita">Prevista</th><th class="direita">Lecionada</th><th class="direita">%</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="ud in m.uds" :key="ud.id">
                <tr class="linha-ud">
                  <td class="num">{{ rotuloUd(ud) }}</td>
                  <td colspan="2"><strong>{{ ud.nome }}</strong></td>
                  <td class="direita num"><strong>{{ ud.ch }}</strong></td>
                  <td class="direita num"><strong>{{ ud.lecionada }}</strong></td>
                  <td class="direita num"><strong>{{ pct(ud.lecionada, ud.ch) }}%</strong></td>
                </tr>
                <tr v-for="a in ud.assuntos" :key="a.id">
                  <td></td>
                  <td>
                    {{ a.nome }}
                    <span v-if="a.pratico" class="selo info">Prática</span>
                  </td>
                  <td class="direita num">{{ a.docentes }}</td>
                  <td class="direita num">{{ a.ch }}</td>
                  <td class="direita num" :class="{ excedeu: a.lecionada > a.ch }">{{ a.lecionada }}</td>
                  <td class="direita num">
                    <span class="barra" :style="{ '--p': Math.min(100, pct(a.lecionada, a.ch)) + '%' }">{{ pct(a.lecionada, a.ch) }}%</span>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </section>
      <p class="sutil fonte">{{ turma.curriculo.versao }}</p>
    </template>
  </div>
</template>

<style scoped>
.resumo {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 1px; margin: 0 0 1.25rem; background: var(--linha);
  border: 1px solid var(--linha); border-radius: var(--raio); overflow: hidden;
}
.resumo > div { background: var(--superficie); padding: 0.8rem 1rem; }
.resumo dt { font-size: 0.8rem; color: var(--texto-2); }
.resumo dd { margin: 0; font-family: var(--fonte-titulo); font-size: 1.5rem; font-weight: 600; }
.resumo small { font-family: var(--fonte); font-size: 0.85rem; font-weight: 400; color: var(--texto-2); }
.linha-ud td { background: var(--nevoa); }
.selo { margin-left: 0.4rem; font-size: 0.72rem; }
.excedeu { color: var(--ambar); font-weight: 600; }
.barra {
  display: inline-block; min-width: 3.2rem; padding: 0.05rem 0.35rem; border-radius: var(--raio-p);
  background: linear-gradient(90deg, var(--azul-fundo) var(--p), transparent var(--p));
}
.fonte { font-size: 0.82rem; }
</style>
