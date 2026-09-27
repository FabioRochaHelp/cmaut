<script setup>
// Ata de conclusão (notas finais, frequência e situação) e relação de
// concludentes com os dados do certificado (planilha enviada à ESB).
import { computed, ref } from 'vue'
import { useTurmaStore } from '@/stores/turma'
import { useUiStore } from '@/stores/ui'
import { situacaoFinal, situacaoFrequencia } from '../../calculo/progressao.js'
import { fmtNota } from '@/utils/notas'
import { fmtData } from '@/utils/datas'
import { abreviarPosto, nomeAluno } from '@/utils/nomes'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Icone from '@/components/Icone.vue'

const turma = useTurmaStore()
const ui = useUiStore()
const aba = ref('ata')
const somenteAprovados = ref(true)

const SITUACAO = {
  aprovado: { texto: 'Aprovado', classe: 'ok' },
  reprovado: { texto: 'Reprovado', classe: 'bloqueio' },
  pendente: { texto: 'Pendente', classe: 'atencao' }
}
const ORDEM = { aprovado: 0, pendente: 1, reprovado: 2 }

const cargaTotal = computed(() => turma.curriculo?.cargaTotal || 0)
const linhas = computed(() => {
  const lista = turma.alunosAtivos.map((a) => {
    const r = a.resumoProgressao
    const final = situacaoFinal(r, turma.materias, cargaTotal.value)
    const freq = situacaoFrequencia(r?.frequencia, cargaTotal.value)
    const frequencia = cargaTotal.value ? Math.max(0, 100 - (freq.ausencia / cargaTotal.value) * 100) : null
    return { aluno: a, final, frequencia, mediaGeral: r?.notas?.mediaGeral ?? null }
  })
  // Classificação: aprovados pela média geral (desempate pelo número)
  lista.sort(
    (x, y) =>
      ORDEM[x.final.codigo] - ORDEM[y.final.codigo] ||
      (y.mediaGeral ?? -1) - (x.mediaGeral ?? -1) ||
      (Number(x.aluno.numero) || 999) - (Number(y.aluno.numero) || 999)
  )
  let posicao = 0
  return lista.map((l) => ({ ...l, classificacao: l.final.codigo === 'aprovado' ? ++posicao : null }))
})
const contagem = computed(() => {
  const c = { aprovado: 0, pendente: 0, reprovado: 0 }
  linhas.value.forEach((l) => c[l.final.codigo]++)
  return c
})
const desligados = computed(() => turma.alunos.filter((a) => a.situacao === 'desligado'))
const notaFinal = (a, id) => a.resumoProgressao?.notas?.materias?.[id]?.notaFinal ?? null

// ---------- Relação para o certificado ----------
const COLUNAS = [
  ['posto', 'Posto/Grad.'], ['re', 'RE'], ['nome', 'Nome completo'], ['nomeGuerra', 'Nome de guerra'], ['opm', 'OPM'],
  ['telefone', 'Telefone'], ['email', 'E-mail'], ['dataNascimento', 'Data de nasc.'], ['naturalidade', 'Naturalidade'],
  ['uf', 'Estado'], ['nomePai', 'Nome do pai'], ['nomeMae', 'Nome da mãe']
]
const certificado = computed(() =>
  linhas.value
    .filter((l) => !somenteAprovados.value || l.final.codigo === 'aprovado')
    .map((l, i) => ({ numero: i + 1, aluno: l.aluno }))
)
const valor = (a, c) => (c === 'dataNascimento' ? (a[c] ? fmtData(a[c]) : '') : c === 'posto' ? abreviarPosto(a[c]) : a[c] || '')
const faltando = (a) => COLUNAS.filter(([c]) => !['telefone', 'email'].includes(c) && !a[c]).length

async function copiarPlanilha() {
  const linhasTsv = [
    ['Nº', ...COLUNAS.map(([, t]) => t)].join('\t'),
    ...certificado.value.map((l) => [l.numero, ...COLUNAS.map(([c]) => valor(l.aluno, c))].join('\t'))
  ]
  try {
    await navigator.clipboard.writeText(linhasTsv.join('\n'))
    ui.avisar('Relação copiada. Cole na planilha do certificado.')
  } catch {
    ui.avisar('Não foi possível copiar. Use a impressão ou selecione a tabela.', 'erro')
  }
}
const imprimir = () => window.print()
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina nao-imprimir">
      <div>
        <h1>Conclusão do curso</h1>
        <p>Aprovado: fases práticas concluídas, nota final 5 ou mais em todas as matérias e presença em ao menos 75% da carga horária.</p>
      </div>
      <div class="acoes">
        <div class="segmentado" role="group" aria-label="Documento">
          <button :class="{ ativo: aba === 'ata' }" @click="aba = 'ata'">Ata</button>
          <button :class="{ ativo: aba === 'certificado' }" @click="aba = 'certificado'">Certificado</button>
        </div>
        <button class="btn" @click="imprimir"><Icone nome="imprimir" :tamanho="18" /> Imprimir</button>
      </div>
    </div>

    <EstadoVazio
      v-if="!turma.curriculo"
      class="painel"
      titulo="Esta turma ainda não tem currículo"
      texto="A ata usa as notas por matéria e a carga horária do CEP. Aplique o currículo no menu Currículo."
    />

    <!-- Ata de conclusão -->
    <article v-else-if="aba === 'ata'" class="painel documento">
      <header class="doc-cabecalho">
        <p>Polícia Militar do Estado de São Paulo – Corpo de Bombeiros</p>
        <h2>Ata de conclusão</h2>
        <p><strong>Curso de Especialização Profissional – Mergulho Autônomo</strong></p>
        <p>
          {{ turma.turma?.nome }}<template v-if="turma.turma?.local"> – {{ turma.turma.local }}</template><br />
          Período de {{ fmtData(turma.turma?.inicio) }} a {{ fmtData(turma.turma?.fim) }}. Carga horária de {{ cargaTotal }} horas-aula ({{ turma.curriculo.versao }}).
        </p>
        <p class="resumo-ata">
          {{ linhas.length }} aluno(s) ao final: {{ contagem.aprovado }} aprovado(s), {{ contagem.reprovado }} reprovado(s)<template v-if="contagem.pendente">, {{ contagem.pendente }} com pendência</template>.
          <template v-if="desligados.length"> {{ desligados.length }} desligado(s) durante o curso.</template>
        </p>
      </header>

      <div class="rolagem">
        <table class="tabela ata">
          <thead>
            <tr>
              <th>Class.</th><th>Nº</th><th>Aluno</th><th>RE</th>
              <th v-for="m in turma.materias" :key="m.id" class="direita" :title="m.nome">{{ m.nome }}</th>
              <th class="direita">Média geral</th><th class="direita">Frequência</th><th>Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in linhas" :key="l.aluno.id">
              <td class="num">{{ l.classificacao ? `${l.classificacao}º` : '—' }}</td>
              <td class="num">{{ l.aluno.numero }}</td>
              <td>{{ nomeAluno(l.aluno) }}</td>
              <td class="num">{{ l.aluno.re }}</td>
              <td v-for="m in turma.materias" :key="m.id" class="direita num">{{ fmtNota(notaFinal(l.aluno, m.id)) }}</td>
              <td class="direita num"><strong>{{ fmtNota(l.mediaGeral) }}</strong></td>
              <td class="direita num">{{ l.frequencia === null ? '—' : `${fmtNota(l.frequencia)}%` }}</td>
              <td><span class="selo" :class="SITUACAO[l.final.codigo].classe">{{ SITUACAO[l.final.codigo].texto }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <section v-if="linhas.some((l) => l.final.motivos.length)" class="motivos">
        <h3>Observações</h3>
        <ul>
          <template v-for="l in linhas" :key="l.aluno.id">
            <li v-if="l.final.motivos.length"><strong>{{ nomeAluno(l.aluno) }}:</strong> {{ l.final.motivos.join('; ') }}.</li>
          </template>
        </ul>
      </section>

      <section v-if="desligados.length" class="motivos">
        <h3>Desligados</h3>
        <ul>
          <li v-for="a in desligados" :key="a.id">
            <strong>{{ nomeAluno(a) }}</strong> (RE {{ a.re }}), em {{ fmtData(a.desligamento?.data) }}: {{ a.desligamento?.motivo || '—' }}.
          </li>
        </ul>
      </section>

      <div class="assinaturas">
        <div><span></span>Coordenador do curso</div>
        <div><span></span>Comandante</div>
      </div>
    </article>

    <!-- Relação para o certificado -->
    <section v-else class="painel sem-padding">
      <header class="nao-imprimir">
        <label class="opcao"><input v-model="somenteAprovados" type="checkbox" /> Somente aprovados</label>
        <button class="btn btn-p" :disabled="!certificado.length" @click="copiarPlanilha">Copiar para a planilha</button>
      </header>
      <EstadoVazio v-if="!certificado.length" titulo="Nenhum aluno nesta relação" />
      <div v-else class="rolagem">
        <table class="tabela certificado">
          <thead><tr><th>Nº</th><th v-for="[c, t] in COLUNAS" :key="c">{{ t }}</th></tr></thead>
          <tbody>
            <tr v-for="l in certificado" :key="l.aluno.id">
              <td class="num">{{ l.numero }}</td>
              <td v-for="[c] in COLUNAS" :key="c" :class="{ falta: !l.aluno[c] && !['telefone', 'email'].includes(c) }">{{ valor(l.aluno, c) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="certificado.some((l) => faltando(l.aluno))" class="aviso atencao falta-aviso nao-imprimir">
        Há dados do certificado em branco (destacados). Complete no cadastro de cada aluno (Editar dados).
      </p>
    </section>
  </div>
</template>

<style scoped>
.documento { max-width: 1100px; }
.doc-cabecalho { display: block; text-align: center; margin-bottom: 1rem; }
.doc-cabecalho p { margin: 0.2rem 0; }
.doc-cabecalho h2 { margin: 0.4rem 0; font-size: 1.6rem; }
.resumo-ata { margin-top: 0.6rem !important; color: var(--texto-2); }
.ata th { white-space: normal; max-width: 8rem; }
.motivos { margin-top: 1rem; font-size: 0.9rem; }
.motivos h3 { font-size: 1rem; margin: 0 0 0.3rem; }
.motivos ul { margin: 0; padding-left: 1.1rem; }
.assinaturas { display: flex; justify-content: space-around; gap: 2rem; margin-top: 3.5rem; text-align: center; font-size: 0.9rem; }
.assinaturas span { display: block; width: 16rem; max-width: 100%; border-top: 1px solid var(--texto); margin-bottom: 0.3rem; }
.certificado td { white-space: nowrap; font-size: 0.85rem; }
.certificado td.falta { background: var(--ambar-fundo); }
.falta-aviso { margin: 0.75rem 1.25rem 1rem; }
@media print {
  .documento { max-width: none; }
  .certificado td { font-size: 8pt; }
  .certificado td.falta { background: none; }
}
</style>
