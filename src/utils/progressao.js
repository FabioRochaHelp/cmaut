// Recalcula resumoProgressao dos alunos a partir dos registros da turma.
// Chamado pelo app logo após cada lançamento que afeta a progressão
// (mergulho validado ou retificado, avaliação, chamada, atividade, fases,
// liberações). Inclui as notas por matéria e a frequência em horas-aula.
// O cálculo em si é o mesmo módulo puro testado em calculo/.
import { collection, db, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from '@/banco'
import { calcularNotas, calcularProgressao, contarFrequencia } from '../../calculo/progressao.js'

const dadosDe = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }))

// alunoIds: lista de alunos afetados; sem lista, recalcula a turma inteira.
export async function recalcularProgressao(turmaId, alunoIds = null) {
  const base = doc(db, 'turmas', turmaId)
  const ids = alunoIds ? [...new Set(alunoIds.filter(Boolean))] : null
  if (ids && !ids.length) return

  const colAvaliacoes = collection(base, 'avaliacoes')
  const colMergulhos = collection(base, 'mergulhos')
  const validados = where('status', '==', 'validado')

  // Poucos alunos: consulta só os registros deles. Turma inteira: lê tudo de uma vez.
  const porAluno = ids && ids.length <= 3
  const [turma, atividades, alunos, fases, frequencias, avaliacoes, mergulhos] = await Promise.all([
    getDoc(base).then((s) => s.data() || {}),
    getDocs(collection(base, 'atividades')).then(dadosDe),
    getDocs(collection(base, 'alunos')).then(dadosDe),
    getDocs(collection(base, 'fases')).then(dadosDe),
    getDocs(collection(base, 'frequencias')).then((s) => s.docs.map((d) => d.data())),
    porAluno
      ? Promise.all(ids.map((a) => getDocs(query(colAvaliacoes, where('alunoId', '==', a))))).then((l) =>
          l.flatMap((s) => s.docs.map((d) => d.data()))
        )
      : getDocs(colAvaliacoes).then((s) => s.docs.map((d) => d.data())),
    porAluno
      ? Promise.all(ids.map((a) => getDocs(query(colMergulhos, where('alunoId', '==', a), validados)))).then((l) =>
          l.flatMap((s) => s.docs.map((d) => d.data()))
        )
      : getDocs(query(colMergulhos, validados)).then((s) => s.docs.map((d) => d.data()))
  ])

  const materias = turma.curriculo?.materias || []
  const temposPorAtividade = Object.fromEntries(atividades.map((a) => [a.id, a.tempos || 0]))
  const alvos = ids ? alunos.filter((a) => ids.includes(a.id)) : alunos
  // Gravações individuais: em lote, as consultas das regras (perfil, equipe)
  // somariam acima do limite de 20 acessos por operação
  await Promise.all(
    alvos.map((aluno) => {
      const doAluno = avaliacoes.filter((a) => a.alunoId === aluno.id)
      const resumo = calcularProgressao({
        fases,
        avaliacoes: doAluno,
        mergulhos: mergulhos.filter((m) => m.alunoId === aluno.id),
        liberacoes: aluno.liberacoes || {}
      })
      resumo.frequencia = contarFrequencia(frequencias, aluno.id, temposPorAtividade)
      resumo.notas = calcularNotas(doAluno, materias)
      resumo.atualizadoEm = serverTimestamp()
      return updateDoc(doc(base, 'alunos', aluno.id), { resumoProgressao: resumo })
    })
  )
}

// Versão "dispara e esquece" para usar depois de um lançamento: não trava a
// tela e, sem internet, fica na fila local como os demais registros.
export function atualizarProgressao(turmaId, alunoIds = null) {
  if (!turmaId) return
  recalcularProgressao(turmaId, alunoIds).catch((e) => console.warn('Falha ao recalcular a progressão', e))
}
