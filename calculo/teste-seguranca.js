// Testes das medidas de segurança do CEP: node teste-seguranca.js
import assert from 'node:assert/strict'
import { avisosSeguranca } from './seguranca.js'

const codigos = (s) => avisosSeguranca(s).map((a) => a.codigo).sort()
const instr = (...nomes) => nomes.map((nome) => ({ id: null, nome }))
const completa = { kitAph: ['a', 'b'], comunicacao: 'HT', hospital: 'HR', camara: 'Santos', transporte: 'UR', botes: 2, mares: true, caboFundo: true }

// 1. Piscina com tudo em ordem: sem avisos
assert.deepEqual(codigos({ instrutores: instr('A', 'B'), octopus: 'A', ambiente: 'piscina', alunos: 8, seguranca: completa }), [])

// 2. Sessão vazia: instrutores, octopus, kit, comunicação e hospital
assert.deepEqual(codigos({ ambiente: 'piscina' }), ['comunicacao', 'hospital', 'instrutores', 'kit_aph', 'octopus'])

// 3. Octopus com instrutor que não está na sessão
assert.ok(codigos({ instrutores: instr('A', 'B'), octopus: 'C', seguranca: completa }).includes('octopus'))

// 4. UD-05 exige 4 instrutores
assert.deepEqual(codigos({ instrutores: instr('A', 'B'), octopus: 'A', assuntoId: 'M2-UD05-A04', ambiente: 'piscina', seguranca: completa }), ['instrutores_ud'])
assert.deepEqual(codigos({ instrutores: instr('A', 'B', 'C', 'D'), octopus: 'A', assuntoId: 'M2-UD06-A01', seguranca: completa }), [])

// 5. Represa: botes (1 a cada 5), duplas, câmara e transporte
assert.deepEqual(
  codigos({
    instrutores: instr('A', 'B'), octopus: 'A', ambiente: 'represa', alunos: 11, alunosSemDupla: 1,
    seguranca: { ...completa, botes: 2, camara: '' }
  }),
  ['botes', 'camara', 'duplas']
)

// 6. Mar sem tábua de marés
assert.deepEqual(codigos({ instrutores: instr('A', 'B'), octopus: 'A', ambiente: 'mar', alunos: 4, seguranca: { ...completa, mares: false } }), ['mares'])

// 7. Profundo (> 30 m): um instrutor por dupla e cabo de fundo
assert.deepEqual(
  codigos({
    instrutores: instr('A', 'B', 'C', 'D'), octopus: 'A', ambiente: 'mar', alunos: 10, duplas: 5, profundidadeMax: 39,
    seguranca: { ...completa, caboFundo: false }
  }),
  ['cabo_fundo', 'profundo_instrutores']
)
assert.deepEqual(codigos({ instrutores: instr('A', 'B'), octopus: 'A', ambiente: 'piscina', duplas: 5, profundidadeMax: 30, seguranca: completa }), [])

console.log('Todos os testes de segurança passaram.')
