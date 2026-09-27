<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useTurmaStore } from '@/stores/turma'
import { nomeAluno } from '@/utils/nomes'
import { situacaoFrequencia } from '../../calculo/progressao.js'
import { SITUACOES_NOTA, fmtNota } from '@/utils/notas'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Icone from '@/components/Icone.vue'

const turma = useTurmaStore()
const router = useRouter()

const alunos = computed(() =>
  [...turma.alunosAtivos].sort((a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999) || a.nome.localeCompare(b.nome))
)
const notaDe = (a, materiaId) => a.resumoProgressao?.notas?.materias?.[materiaId] || null
const freqDe = (a) => situacaoFrequencia(a.resumoProgressao?.frequencia, turma.curriculo?.cargaTotal)

const imprimir = () => window.print()
</script>

<template>
  <div class="pagina">
    <div class="cabecalho-pagina">
      <div>
        <h1>Quadro de notas</h1>
        <p>
          Média da matéria = (VC + 2 × VE) / 3. Com 7 ou mais o aluno é dispensado da VF; abaixo disso, nota final = (média + VF) / 2.
          Aprovado com nota final 5. Frequência mínima: 75% da carga horária do curso.
        </p>
      </div>
      <button v-if="turma.curriculo" class="btn nao-imprimir" @click="imprimir"><Icone nome="imprimir" :tamanho="18" /> Imprimir</button>
    </div>

    <EstadoVazio
      v-if="!turma.curriculo"
      class="painel"
      titulo="Esta turma ainda não tem currículo"
      texto="As notas são calculadas por matéria do CEP. Aplique o currículo no menu Currículo."
    />

    <section v-else class="painel sem-padding">
      <EstadoVazio v-if="!alunos.length" titulo="Nenhum aluno cadastrado" />
      <div v-else class="rolagem">
        <table class="tabela quadro">
          <thead>
            <tr>
              <th rowspan="2" class="col-aluno">Aluno</th>
              <th v-for="m in turma.materias" :key="m.id" colspan="3" class="centro grupo">{{ m.numero }}. {{ m.nome }}</th>
              <th rowspan="2" class="direita">Média geral</th>
              <th rowspan="2" class="direita">Ausência (h-a)</th>
            </tr>
            <tr>
              <template v-for="m in turma.materias" :key="m.id">
                <th class="direita">Média</th><th class="direita">VF</th><th class="direita">Final</th>
              </template>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in alunos" :key="a.id" class="clicavel" @click="router.push(`/alunos/${a.id}`)">
              <td class="col-aluno">
                <span v-if="a.numero" class="num numero">{{ a.numero }}</span>
                <strong>{{ nomeAluno(a) }}</strong>
              </td>
              <template v-for="m in turma.materias" :key="m.id">
                <td class="direita num">{{ fmtNota(notaDe(a, m.id)?.media) }}</td>
                <td class="direita num">{{ fmtNota(notaDe(a, m.id)?.vf) }}</td>
                <td class="direita num">
                  <span class="selo" :class="SITUACOES_NOTA[notaDe(a, m.id)?.situacao || 'sem_nota'].classe" :title="SITUACOES_NOTA[notaDe(a, m.id)?.situacao || 'sem_nota'].texto">
                    {{ notaDe(a, m.id)?.notaFinal !== null && notaDe(a, m.id)?.notaFinal !== undefined ? fmtNota(notaDe(a, m.id).notaFinal) : SITUACOES_NOTA[notaDe(a, m.id)?.situacao || 'sem_nota'].curto }}
                  </span>
                </td>
              </template>
              <td class="direita num"><strong>{{ fmtNota(a.resumoProgressao?.notas?.mediaGeral) }}</strong></td>
              <td class="direita num">
                <span :class="{ critico: freqDe(a).excedeu, atencao: !freqDe(a).excedeu && freqDe(a).atencao }" class="ausencia">
                  {{ freqDe(a).ausencia }} / {{ freqDe(a).limite }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <p class="sutil legenda">
      <span v-for="(s, k) in SITUACOES_NOTA" :key="k"><span class="selo" :class="s.classe">{{ s.curto }}</span> {{ s.texto }}</span>
    </p>
  </div>
</template>

<style scoped>
.quadro th.grupo { border-left: 1px solid var(--linha); }
.col-aluno { min-width: 12rem; position: sticky; left: 0; background: var(--superficie); z-index: 1; }
.numero { display: inline-block; min-width: 1.8rem; margin-right: 0.4rem; font-weight: 600; color: var(--texto-3); }
.quadro .selo { font-size: 0.8rem; }
.ausencia { display: inline-block; border-radius: 999px; padding: 0.05rem 0.45rem; }
.ausencia.atencao { background: var(--ambar-fundo); color: var(--ambar); font-weight: 600; }
.ausencia.critico { background: var(--vermelho); color: #fff; font-weight: 600; }
.legenda { display: flex; flex-wrap: wrap; gap: 0.4rem 1.25rem; font-size: 0.82rem; }
</style>
