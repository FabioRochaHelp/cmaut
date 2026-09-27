// Testes do cálculo de progressão: node teste-progressao.js
import assert from 'node:assert/strict'
import { calcularProgressao, calcularNotas, contarFrequencia, limiteAusencia, situacaoFinal, situacaoFrequencia } from './progressao.js'

const fases = [
  { id: 'f1', ordem: 1, criterios: { notaMinima: 7 } },
  { id: 'f2', ordem: 2, criterios: { habilidades: ['Apneia', 'Flutuação'], mergulhosMinimos: 2, minutosFundoMinimos: 60 } },
  { id: 'f3', ordem: 3, criterios: {} }
]

// 1. Sem registros: f1 em andamento, demais bloqueadas
let r = calcularProgressao({ fases })
assert.equal(r.fases.f1.status, 'em_andamento')
assert.equal(r.fases.f2.status, 'bloqueada')
assert.equal(r.faseAtual, 'f1')

// 2. Reprovou e depois passou: vale a melhor tentativa
r = calcularProgressao({
  fases,
  avaliacoes: [
    { faseId: 'f1', tipo: 'teorica', titulo: 'Física do mergulho', nota: 5 },
    { faseId: 'f1', tipo: 'teorica', titulo: 'física do mergulho ', nota: 8 },
    { faseId: 'f1', tipo: 'teorica', titulo: 'Fisiologia', nota: 7 }
  ]
})
assert.equal(r.fases.f1.status, 'concluida')
assert.equal(r.fases.f1.mediaTeorica, 7.5)
assert.equal(r.fases.f2.status, 'em_andamento')

// 3. Uma disciplina abaixo da mínima impede conclusão
r = calcularProgressao({
  fases,
  avaliacoes: [
    { faseId: 'f1', tipo: 'teorica', titulo: 'A', nota: 10 },
    { faseId: 'f1', tipo: 'teorica', titulo: 'B', nota: 6 }
  ]
})
assert.equal(r.fases.f1.status, 'em_andamento')
assert.deepEqual(r.fases.f1.disciplinasAbaixo, ['B'])

// 4. Fase prática com habilidades e mergulhos
const avOk = [{ faseId: 'f1', tipo: 'teorica', titulo: 'A', nota: 9 }]
r = calcularProgressao({
  fases,
  avaliacoes: [
    ...avOk,
    { faseId: 'f2', tipo: 'pratica', itens: [{ habilidade: 'apneia', resultado: 'apto' }, { habilidade: 'Flutuação', resultado: 'nao_apto' }] }
  ],
  mergulhos: [{ faseId: 'f2', tempoFundo: 40, profundidadeMax: 4 }]
})
assert.equal(r.fases.f2.status, 'em_andamento')
assert.deepEqual(r.fases.f2.habilidadesPendentes, ['Flutuação'])
assert.ok(r.fases.f2.progresso > 0 && r.fases.f2.progresso < 1)
assert.equal(r.totais.profundidadeMax, 4)

r = calcularProgressao({
  fases,
  avaliacoes: [
    ...avOk,
    { faseId: 'f2', tipo: 'pratica', itens: [{ habilidade: 'Apneia', resultado: 'apto' }, { habilidade: 'Flutuação', resultado: 'apto' }] }
  ],
  mergulhos: [{ faseId: 'f2', tempoFundo: 30 }, { faseId: 'f2', tempoFundo: 30 }]
})
assert.equal(r.fases.f2.status, 'concluida')

// 5. Fase sem critérios só conclui por liberação
assert.equal(r.fases.f3.status, 'em_andamento')
assert.equal(r.fases.f3.semCriterios, true)
assert.equal(r.concluido, false)

// 6. Liberação por exceção
r = calcularProgressao({ fases, liberacoes: { f1: { motivo: 'x' } } })
assert.equal(r.fases.f1.status, 'concluida')
assert.equal(r.fases.f1.liberadaPorExcecao, true)
assert.equal(r.fases.f2.status, 'em_andamento')

// 7. Frequência
const docsFreq = [
  { atividadeId: 'x', registros: { a: 'P' } },
  { atividadeId: 'y', registros: { a: 'F' } },
  { atividadeId: 'z', registros: { a: 'J', b: 'F' } }
]
let f = contarFrequencia(docsFreq, 'a')
assert.equal(f.presencas, 1)
assert.equal(f.faltas, 1)
assert.equal(f.justificadas, 1)
assert.equal(f.horasPresentes, 0)

// 8. Frequência em horas-aula e limite de 25% de ausência (curso de 222 h-a)
f = contarFrequencia(docsFreq, 'a', { x: 9, y: 4, z: 2 })
assert.deepEqual(
  [f.horasPresentes, f.horasFaltas, f.horasJustificadas],
  [9, 4, 2]
)
assert.equal(limiteAusencia(222), 55)
let sf = situacaoFrequencia(f, 222)
assert.equal(sf.ausencia, 6)
assert.equal(sf.excedeu, false)
sf = situacaoFrequencia({ horasFaltas: 50, horasJustificadas: 6 }, 222)
assert.equal(sf.excedeu, true)

// 9. Notas por matéria: M = (VC + 2·VE)/3, dispensa com 7, VF, aprovação com 5
const nt = (materiaId, verificacao, nota, data = '2026-01-01') => ({ tipo: 'teorica', materiaId, verificacao, nota, data })
const materias = [{ id: 'M1' }, { id: 'M2' }, { id: 'M3' }]
let n = calcularNotas(
  [
    nt('M1', 'VC', 6), nt('M1', 'VC', 8), nt('M1', 'VE', 8.5), // VC 7, VE 8.5 -> M 8 (dispensado)
    nt('M2', 'VC', 4), nt('M2', 'VE', 6), // M 5.33 -> aguarda VF
    nt('M3', 'VE', 5), nt('M3', 'VF', 4) // M 5, VF 4 -> 4.5 reprovado
  ],
  materias
)
assert.equal(n.materias.M1.media, 8)
assert.equal(n.materias.M1.situacao, 'dispensado')
assert.equal(n.materias.M1.notaFinal, 8)
assert.equal(n.materias.M2.media, 5.33)
assert.equal(n.materias.M2.situacao, 'aguardando_vf')
assert.equal(n.materias.M2.notaFinal, null)
assert.equal(n.materias.M3.notaFinal, 4.5)
assert.equal(n.materias.M3.situacao, 'reprovado')
assert.equal(n.mediaGeral, null)
assert.equal(n.reprovado, true)

n = calcularNotas([nt('M1', 'VC', 7), nt('M2', 'VE', 4), nt('M2', 'VF', 6), nt('M3', 'VE', 9)], materias)
assert.equal(n.materias.M2.notaFinal, 5)
assert.equal(n.materias.M2.situacao, 'aprovado')
assert.equal(n.mediaGeral, 7)

// Lançamentos antigos (sem matéria ou sem verificação) e práticas são ignorados
n = calcularNotas([{ tipo: 'teorica', titulo: 'Física', nota: 9 }, { tipo: 'pratica', materiaId: 'M1', verificacao: 'VC' }], materias)
assert.equal(n.materias.M1.situacao, 'sem_nota')

// 10. Exercícios do currículo e profundidade mínima (mergulhos de qualquer fase)
const fasesCep = [{ id: 'aberto', ordem: 1, criterios: { exerciciosObrigatorios: ['M2-UD05-A04', 'M2-UD05-A05'], profundidadeMinima: 39 } }]
r = calcularProgressao({
  fases: fasesCep,
  mergulhos: [{ faseId: 'outra', assuntoId: 'M2-UD05-A04', tempoFundo: 30, profundidadeMax: 8 }]
})
assert.equal(r.fases.aberto.status, 'em_andamento')
assert.deepEqual(r.fases.aberto.exerciciosPendentes, ['M2-UD05-A05'])
assert.ok(r.fases.aberto.progresso > 0 && r.fases.aberto.progresso < 1)
r = calcularProgressao({
  fases: fasesCep,
  mergulhos: [
    { faseId: 'outra', assuntoId: 'M2-UD05-A04', tempoFundo: 30, profundidadeMax: 8 },
    { faseId: 'aberto', assuntoId: 'M2-UD05-A05', tempoFundo: 12, profundidadeMax: 38.5 }
  ]
})
assert.equal(r.fases.aberto.status, 'em_andamento')
assert.equal(r.fases.aberto.exerciciosPendentes.length, 0)
r = calcularProgressao({
  fases: fasesCep,
  mergulhos: [
    { faseId: 'outra', assuntoId: 'M2-UD05-A04', tempoFundo: 30, profundidadeMax: 8 },
    { faseId: 'aberto', assuntoId: 'M2-UD05-A05', tempoFundo: 12, profundidadeMax: 39 }
  ]
})
assert.equal(r.fases.aberto.status, 'concluida')

// 11. Situação final para a ata
const mats = [{ id: 'M1', nome: 'Medicina' }, { id: 'M2', nome: 'Equipamento' }]
const notasOk = { materias: { M1: { situacao: 'dispensado', notaFinal: 8 }, M2: { situacao: 'aprovado', notaFinal: 6 } } }
assert.equal(situacaoFinal({ concluido: true, notas: notasOk, frequencia: { horasFaltas: 10 } }, mats, 222).codigo, 'aprovado')
let sfin = situacaoFinal({ concluido: false, notas: { materias: { M1: notasOk.materias.M1, M2: { situacao: 'aguardando_vf' } } } }, mats, 222)
assert.equal(sfin.codigo, 'pendente')
assert.equal(sfin.motivos.length, 2)
sfin = situacaoFinal({ concluido: true, notas: notasOk, frequencia: { horasFaltas: 60 } }, mats, 222)
assert.equal(sfin.codigo, 'reprovado')
sfin = situacaoFinal({ concluido: false, notas: { materias: { ...notasOk.materias, M2: { situacao: 'reprovado' } } } }, mats, 222)
assert.equal(sfin.codigo, 'reprovado')

console.log('Todos os testes de progressão passaram.')
