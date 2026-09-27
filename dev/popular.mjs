// Popula o banco de desenvolvimento com uma turma de teste em andamento
// (cerca de três semanas de curso). Dados fictícios. Pode ser rodado de novo:
// apaga e recria a turma "turma-teste" e os usuários @teste.local.
//
//   npm run ambiente:popular
//
// Senha de todos os usuários de teste: teste1234
import { execFileSync, spawnSync } from 'node:child_process'
import { CEP_2011, listaAssuntos } from '../src/utils/curriculo.js'
import { FASES_SUGERIDAS, MISSAO_KIT_APH } from '../src/utils/constantes.js'
import { nomeAluno, rotuloDocente } from '../src/utils/nomes.js'
import { calcularNotas, calcularProgressao, contarFrequencia } from '../calculo/progressao.js'

const CONTAINER = 'cmaut-dev-mysql-1'
const T = 'turma-teste'
const SENHA = 'teste1234'

// ---------- Utilitários ----------
let semente = 20260907
function aleatorio() {
  semente = (semente + 0x6d2b79f5) | 0
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const entre = (a, b) => a + Math.floor(aleatorio() * (b - a + 1))
const nota = (min, max) => Math.round((min + aleatorio() * (max - min)) * 2) / 2
const iso = (d) => d.toLocaleDateString('sv-SE')
const somarDias = (d, n) => {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}
const ts = (dataIso, hora = '12:00') => ({ __ts: new Date(`${dataIso}T${hora}:00`).getTime() })
const agora = () => ({ __ts: Date.now() })
let seq = 0
const id = (prefixo) => `${prefixo}${String(++seq).padStart(4, '0')}`

const docs = new Map() // caminho => dados
const put = (caminho, dados) => docs.set(caminho, dados)

// ---------- Datas: início numa segunda-feira, ~3 semanas atrás ----------
const hojeData = new Date()
hojeData.setHours(12, 0, 0, 0)
const inicio = somarDias(hojeData, -20)
inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7))
const diasLetivos = []
for (let d = new Date(inicio); d < hojeData; d = somarDias(d, 1)) {
  if (d.getDay() >= 1 && d.getDay() <= 5) diasLetivos.push(new Date(d))
}
const fim = somarDias(inicio, 6 * 7 - 3)

// ---------- Usuários e equipe ----------
const coord = { uid: 'coordenacao0inicial00000001', nome: 'Coordenação do curso' }
const usuarios = [
  { uid: 'teste-instrutor', email: 'instrutor@teste.local', nome: '2º Sgt PM Ricardo Tavares', role: 'instrutor', turmas: [T] },
  { uid: 'teste-monitor', email: 'monitor@teste.local', nome: 'Cb PM Felipe Moura', role: 'monitor', turmas: [T] },
  { uid: 'teste-saude', email: 'saude@teste.local', nome: 'Cap PM Dra. Helena Prado', role: 'saude', turmas: [] },
  { uid: 'teste-comando', email: 'comando@teste.local', nome: 'Maj PM Sérgio Lemos', role: 'comando', turmas: [] },
  { uid: 'teste-aluno', email: 'aluno@teste.local', nome: 'Rafael Nogueira Campos', role: 'aluno', turmas: [], turmaId: T, alunoId: 'aluno-01' }
]
const instrutor = usuarios[0]
const monitor = usuarios[1]
for (const u of usuarios) {
  put(`usuarios/${u.uid}`, {
    nome: u.nome, email: u.email, role: u.role, ativo: true, turmas: u.turmas,
    turmaId: u.turmaId || null, alunoId: u.alunoId || null, criadoPor: coord.uid, criadoEm: agora()
  })
  if (['instrutor', 'monitor'].includes(u.role)) {
    put(`turmas/${T}/equipe/${u.uid}`, { nome: u.nome, email: u.email, role: u.role, incluidoEm: agora() })
  }
}

// ---------- Turma ----------
const docentes = [
  { id: 'doc-01', posto: 'Cap PM', nomeGuerra: 'Andrade', nome: 'Marcelo Andrade Lima', re: '100001-1', opm: 'ESB' },
  { id: 'doc-02', posto: '1º Ten PM', nomeGuerra: 'Queiroz', nome: 'Paula Queiroz Santos', re: '100002-2', opm: 'GB Mar' },
  { id: 'doc-03', posto: '2º Sgt PM', nomeGuerra: 'Tavares', nome: 'Ricardo Tavares', re: '100003-3', opm: '14º GB' },
  { id: 'doc-04', posto: 'Cb PM', nomeGuerra: 'Moura', nome: 'Felipe Moura', re: '100004-4', opm: '14º GB' },
  { id: 'doc-05', posto: '1º Sgt PM', nomeGuerra: 'Barreto', nome: 'Luís Barreto', re: '100005-5', opm: '4º GB' },
  { id: 'doc-06', posto: 'Civil', nomeGuerra: 'Escola Mar Azul', nome: 'Escola de mergulho parceira (fictícia)', re: '', opm: 'Parceira' }
]
for (const d of docentes) {
  const { id: did, ...dados } = d
  put(`turmas/${T}/docentes/${did}`, { ...dados, telefone: '(18) 90000-0000', email: '', criadoEm: agora() })
}
const rot = (i) => rotuloDocente(docentes[i])

const fases = FASES_SUGERIDAS.map((f, i) => ({ id: `fase-${i + 1}`, ordem: i + 1, ...f }))
for (const { id: fid, ...f } of fases) put(`turmas/${T}/fases/${fid}`, f)

// ---------- Alunos ----------
const BASE_ALUNOS = [
  ['Rafael Nogueira Campos', 'Nogueira', 'Soldado', '14º GB'],
  ['Bruno Henrique Salles', 'Salles', 'Soldado', '14º GB'],
  ['Thiago Martins Rocha', 'Martins', 'Cabo', '11º GB'],
  ['Juliana Pereira Dias', 'Juliana', '3º Sargento', '14º GB'],
  ['André Luiz Ferraz', 'Ferraz', 'Soldado', '9º GB'],
  ['Carlos Eduardo Vieira', 'Vieira', 'Cabo', '14º GB'],
  ['Mateus Oliveira Prado', 'Prado', 'Soldado', '12º GB'],
  ['Gustavo Almeida Reis', 'Almeida', '2º Tenente', '14º GB'],
  ['Leonardo Costa Brito', 'Brito', 'Soldado', '11º GB'],
  ['Fernanda Souza Lima', 'Fernanda', 'Soldado', '14º GB'],
  ['Diego Ramos Teixeira', 'Ramos', 'Cabo', '9º GB'],
  ['Vinícius Batista Cruz', 'Batista', 'Soldado', '12º GB'],
  ['Pedro Henrique Lopes', 'Lopes', 'Soldado', '14º GB'],
  ['Marcos Vinícius Farias', 'Farias', '1º Sargento', '11º GB'],
  ['Eduardo Santos Moreira', 'Moreira', 'Soldado', '14º GB'],
  ['Lucas Gabriel Antunes', 'Antunes', 'Soldado', '9º GB']
]
const CIDADES = ['Presidente Prudente', 'Assis', 'Marília', 'Araçatuba', 'Tupã', 'Ourinhos']
const SANGUE = ['A+', 'O+', 'O-', 'B+', 'AB+', 'A-']
const dataDesligamento = iso(diasLetivos[3])
const alunos = BASE_ALUNOS.map(([nome, guerra, posto, opm], i) => {
  const numero = String(i + 1).padStart(2, '0')
  const a = {
    id: `aluno-${numero}`, numero, nome, nomeGuerra: guerra, posto, opm,
    re: `2${String(10000 + i * 137).padStart(5, '0')}-${i % 10}`,
    telefone: `(18) 9${entre(1000, 9999)}-${entre(1000, 9999)}`, email: `${guerra.toLowerCase()}@exemplo.local`,
    tipoSanguineo: SANGUE[i % SANGUE.length],
    contatoEmergenciaNome: 'Familiar (cônjuge)', contatoEmergenciaTelefone: '(18) 98888-0000',
    tamanhoRoupa: ['M', 'G', 'GG', 'P'][i % 4], tamanhoBota: String(38 + (i % 7)),
    dataNascimento: `${1988 + (i % 12)}-0${1 + (i % 9)}-1${i % 9}`, naturalidade: CIDADES[i % CIDADES.length], uf: 'SP',
    nomePai: `Pai de ${guerra}`, nomeMae: `Mãe de ${guerra}`, observacoes: '',
    situacao: 'ativo', liberacoes: {}
  }
  if (i === 0) a.uid = 'teste-aluno'
  // Aluno 16 desligado a pedido na primeira semana
  if (i === 15) {
    a.situacao = 'desligado'
    a.desligamento = { motivo: 'Desligamento a pedido, por motivos particulares.', data: dataDesligamento, por: coord.uid, porNome: coord.nome }
  }
  return a
})
const ativos = alunos.filter((a) => a.situacao === 'ativo')
const nomeDe = (aid) => nomeAluno(alunos.find((a) => a.id === aid))

// Aptidão: todos aptos por 90 dias; aluno 07 vence em 5 dias; aluno 12 inapto
for (const a of alunos) {
  const validade = a.numero === '07' ? somarDias(hojeData, 5) : somarDias(hojeData, 90)
  put(`turmas/${T}/aptidaoStatus/${a.id}`, {
    apto: a.numero !== '12', validade: ts(iso(validade), '23:59'),
    atualizadoPor: 'teste-saude', atualizadoPorNome: usuarios[2].nome, atualizadoEm: agora()
  })
  put(`saude/${a.id}`, {
    alunoId: a.id, turmaId: T, alunoNome: a.nome,
    observacoes: a.numero === '12' ? 'Otite média em tratamento; reavaliar em 15 dias.' : 'Sem restrições.',
    exames: [{ nome: 'Audiometria', data: iso(somarDias(inicio, -10)), resultado: 'Normal' }],
    atualizadoPor: 'teste-saude', atualizadoEm: agora()
  })
}
const aptoMergulho = (aid) => aid !== 'aluno-12'

// ---------- Atividades (QTS) e frequência ----------
const HORARIOS = ['07:30', '08:30', '09:15', '10:15', '11:00', '13:00', '13:45', '14:45', '15:30']
const assuntos = listaAssuntos(CEP_2011)
const filaTeoria = assuntos.filter((a) => a.materia.id === 'M1' || ['M2-UD01', 'M2-UD02', 'M2-UD03'].includes(a.ud.id)).map((a) => ({ ...a, resta: a.ch }))
const filaPratica = assuntos.filter((a) => a.ud.id === 'M2-UD04').map((a) => ({ ...a, resta: a.ch }))
const filaFisica = assuntos.filter((a) => a.materia.id === 'M3').map((a) => ({ ...a, resta: a.ch }))
const docenteDoAssunto = (a) => (a.materia.id === 'M1' ? rot(1) : a.materia.id === 'M3' ? rot(4) : a.pratico ? `${rot(2)}, ${rot(3)}` : rot(0))

const atividades = []
function agendar(fila, data, tempoInicial, tempos, tipo, local) {
  let t = tempoInicial
  let restante = tempos
  while (restante > 0 && fila.length) {
    const a = fila[0]
    const usar = Math.min(a.resta, restante)
    atividades.push({
      id: id('atv-'), titulo: a.nome, tipo, data, horario: HORARIOS[t], tempos: usar, assuntoId: a.id,
      docentes: docenteDoAssunto(a), local, faseId: a.pratico && a.materia.id === 'M2' ? 'fase-1' : ''
    })
    a.resta -= usar
    restante -= usar
    t += usar
    if (a.resta === 0) fila.shift()
  }
}
diasLetivos.forEach((d, i) => {
  const data = iso(d)
  if (d.getDay() === 5) {
    // Sexta: avaliação (2 h-a) e treinamento físico (3 h-a)
    atividades.push({ id: id('atv-'), titulo: `Avaliação da ${Math.floor(i / 5) + 1}ª semana`, tipo: 'teste', data, horario: '07:30', tempos: 2, assuntoId: '', docentes: rot(0), local: 'Sala de aula', faseId: '' })
    agendar(filaFisica, data, 2, 3, 'educacao_fisica', 'Pista e piscina')
    return
  }
  if (i === 0) {
    atividades.push({ id: id('atv-'), titulo: 'Recepção, conferência de materiais e apresentação do curso', tipo: 'administracao', data, horario: '07:30', tempos: 2, assuntoId: '', docentes: coord.nome, local: 'Auditório', faseId: '' })
    agendar(filaTeoria, data, 2, 3, 'aula', 'Sala de aula')
  } else {
    agendar(filaTeoria, data, 0, 5, 'aula', 'Sala de aula')
  }
  agendar(filaPratica.length ? filaPratica : filaFisica, data, 5, 4, filaPratica.length ? 'pratica_piscina' : 'educacao_fisica', 'Piscina do 14º GB')
})
// Próximos dois dias úteis já planejados no QTS (sem chamada)
for (let d = new Date(hojeData), n = 0; n < 2; d = somarDias(d, 1)) {
  if (d.getDay() < 1 || d.getDay() > 5 || iso(d) < iso(hojeData)) continue
  agendar(filaTeoria, iso(d), 0, 5, 'aula', 'Sala de aula')
  agendar(filaPratica.length ? filaPratica : filaFisica, iso(d), 5, 4, 'pratica_piscina', 'Piscina do 14º GB')
  n++
}
const hojeIso = iso(hojeData)
const frequencias = []
for (const a of atividades) {
  put(`turmas/${T}/atividades/${a.id}`, { ...a, id: undefined, criadoPor: instrutor.uid, criadoPorNome: instrutor.nome, criadoEm: ts(a.data, '07:00') })
  if (a.data >= hojeIso) continue
  const registros = {}
  const justificativas = {}
  for (const al of alunos) {
    if (al.situacao === 'desligado' && a.data > dataDesligamento) continue
    const r = aleatorio()
    // Aluno 09 com muitas faltas (alerta de frequência); os demais, poucas
    if (al.numero === '09') registros[al.id] = r < 0.42 ? 'F' : 'P'
    else if (r < 0.025) registros[al.id] = 'F'
    else if (r < 0.045) {
      registros[al.id] = 'J'
      justificativas[al.id] = 'Consulta médica com atestado.'
    } else registros[al.id] = 'P'
  }
  const f = { atividadeId: a.id, data: a.data, registros, justificativas, atualizadoPor: monitor.uid, atualizadoPorNome: monitor.nome, atualizadoEm: ts(a.data, '17:00') }
  frequencias.push(f)
  put(`turmas/${T}/frequencias/${a.id}`, f)
}

// ---------- Mergulhos ----------
const mergulhos = []
const equipePiscina = [{ id: instrutor.uid, nome: instrutor.nome }, { id: null, nome: rot(2) }]
const segurancaPadrao = { comunicacao: 'HT e VTR', hospital: 'Hospital Regional (fictício)', camara: 'Centro hiperbárico de referência (fictício)', transporte: 'UR do 14º GB' }
function sessao({ data, assuntoId, fase, local, ambiente, prof, tempo, participantes, equipe, pendente = false, extra = {} }) {
  const sessaoId = id('sessao-')
  const lista = participantes.filter(aptoMergulho)
  const kit = lista.slice(0, 2)
  for (let i = 0; i < lista.length; i++) {
    const aid = lista[i]
    const dupla = lista[i % 2 === 0 ? i + 1 : i - 1] || null
    const profundidadeMax = Math.round((prof[0] + aleatorio() * (prof[1] - prof[0])) * 10) / 10
    const tempoFundo = entre(tempo[0], tempo[1])
    const m = {
      sessaoId, alunoId: aid, alunoNome: nomeDe(aid), duplaId: dupla, duplaNome: dupla ? nomeDe(dupla) : null,
      faseId: fase, data, local, ambiente, instrutores: equipe, instrutorId: equipe.find((x) => x.id)?.id || null,
      instrutorNome: equipe.map((x) => x.nome).join(', '), instrutorOctopus: equipe[0].nome, assuntoId,
      noturno: false, roupaSeca: assuntoId === 'M2-UD04-A05', embarcado: false,
      entrada: '14:00', saida: `14:${String(tempoFundo + 5).padStart(2, '0')}`, profundidadeMax, tempoFundo,
      cilindro: String(entre(1, 20)), pressaoInicial: 200, pressaoFinal: entre(60, 110),
      visibilidade: ambiente === 'piscina' ? 10 : 2.5, temperatura: ambiente === 'piscina' ? 27 : 23,
      paradaSeguranca: prof[1] > 5, descompressao: '', observacoes: '',
      seguranca: { kitAph: kit, kitAphNomes: kit.map(nomeDe), botes: ambiente === 'piscina' ? null : Math.ceil(lista.length / 5), mares: false, caboFundo: false, ...segurancaPadrao },
      avisosSeguranca: [], status: pendente ? 'pendente' : 'validado',
      criadoPor: monitor.uid, criadoPorNome: monitor.nome, criadoEm: ts(data, '15:00'), ...extra
    }
    if (!pendente) Object.assign(m, { validadoPor: instrutor.uid, validadoPorNome: instrutor.nome, validadoEm: ts(data, '17:30') })
    const mid = id('merg-')
    put(`turmas/${T}/mergulhos/${mid}`, m)
    mergulhos.push(m)
  }
}
const diasPiscina = [...new Set(atividades.filter((a) => a.tipo === 'pratica_piscina' && a.data < hojeIso).map((a) => a.data))]
const todos = ativos.map((a) => a.id)
diasPiscina.forEach((data, i) => {
  const atividade = atividades.find((a) => a.data === data && a.tipo === 'pratica_piscina')
  const presentes = todos.filter((aid) => frequencias.find((f) => f.atividadeId === atividade.id)?.registros[aid] === 'P')
  sessao({
    data, assuntoId: atividade.assuntoId, fase: 'fase-1', local: 'Piscina do 14º GB', ambiente: 'piscina',
    prof: [2.5, 4.5], tempo: [25, 45], participantes: presentes, equipe: equipePiscina,
    // A última sessão fica aguardando validação do instrutor
    pendente: i === diasPiscina.length - 1
  })
})
// Uma saída em represa (UD-05, subida livre) com os mais adiantados; um instrutor a menos que o CEP prevê
const ultimaQuinta = [...diasLetivos].reverse().find((d) => d.getDay() === 4)
sessao({
  data: iso(ultimaQuinta), assuntoId: 'M2-UD05-A01', fase: 'fase-2', local: 'Represa Laranja Doce (fictício)', ambiente: 'represa',
  prof: [4.8, 5.2], tempo: [30, 40], participantes: todos.slice(0, 8),
  equipe: [{ id: instrutor.uid, nome: instrutor.nome }, { id: null, nome: rot(2) }, { id: null, nome: rot(4) }],
  extra: { avisosSeguranca: ['Exercícios da UD05 preveem 4 instrutores (informados: 3).'] }
})

// ---------- Avaliações ----------
const avaliacoes = []
const sextas = diasLetivos.filter((d) => d.getDay() === 5).map(iso)
function avaliacao(aid, dados) {
  const av = { alunoId: aid, alunoNome: nomeDe(aid), faseId: '', observacao: '', lancadoPor: instrutor.uid, lancadoPorNome: instrutor.nome, criadoEm: ts(dados.data, '16:00'), ...dados }
  put(`turmas/${T}/avaliacoes/${id('aval-')}`, av)
  avaliacoes.push(av)
}
for (const a of ativos) {
  const fraco = ['03', '09', '14'].includes(a.numero)
  if (sextas[0]) {
    avaliacao(a.id, { tipo: 'teorica', materiaId: 'M1', verificacao: 'VC', titulo: 'Prova da 1ª semana (física e fisiologia)', data: sextas[0], nota: fraco ? nota(4, 6) : nota(6.5, 10) })
    avaliacao(a.id, { tipo: 'teorica', materiaId: 'M3', verificacao: 'VE', titulo: 'TAF de natação', data: sextas[0], nota: nota(6, 10) })
  }
  if (sextas[1]) {
    avaliacao(a.id, { tipo: 'teorica', materiaId: 'M1', verificacao: 'VE', titulo: 'Prova de tabelas de mergulho', data: sextas[1], nota: fraco ? nota(4, 6.5) : nota(6.5, 10) })
    avaliacao(a.id, { tipo: 'teorica', materiaId: 'M2', verificacao: 'VC', titulo: 'Prova de equipamentos', data: sextas[1], nota: nota(6, 10) })
  }
}
// VF de Medicina e Fisiologia para dois dos alunos que ficaram abaixo de 7 (o terceiro ainda aguarda)
if (sextas[2]) {
  avaliacao('aluno-03', { tipo: 'teorica', materiaId: 'M1', verificacao: 'VF', titulo: 'VF – Medicina e Fisiologia do Mergulho', data: sextas[2], nota: 7.5 })
  avaliacao('aluno-14', { tipo: 'teorica', materiaId: 'M1', verificacao: 'VF', titulo: 'VF – Medicina e Fisiologia do Mergulho', data: sextas[2], nota: 3 })
}
// Teste prático de habilidades da fase 1: 10 alunos com tudo apto, os demais com pendências
const habilidades = fases[0].criterios.habilidades
const dataPratica = iso(diasLetivos[diasLetivos.length - 2])
ativos.forEach((a, i) => {
  if (!aptoMergulho(a.id)) return
  const completo = i < 10
  const itens = habilidades.map((h, j) => ({ habilidade: h, resultado: completo || j < 5 ? 'apto' : 'nao_apto' }))
  avaliacao(a.id, {
    tipo: 'pratica', faseId: 'fase-1', titulo: 'Teste de habilidades em ambiente controlado', data: dataPratica, tentativa: 1,
    itens, resultadoGeral: itens.every((x) => x.resultado === 'apto') ? 'apto' : 'nao_apto'
  })
})

// ---------- Ocorrências, cangas, missões, enxoval ----------
put(`turmas/${T}/ocorrencias/oc-1`, {
  data: diasPiscina[1] || iso(diasLetivos[1]), tipo: 'Barotrauma', gravidade: 'leve', alunoId: 'aluno-05', alunoNome: nomeDe('aluno-05'),
  local: 'Piscina do 14º GB', descricao: 'Dor no ouvido direito na descida; interrompeu o exercício.', providencias: 'Avaliado pela saúde; liberado no dia seguinte.',
  status: 'encerrada', registradoPor: monitor.uid, registradoPorNome: monitor.nome, criadoEm: agora()
})
put(`turmas/${T}/ocorrencias/oc-2`, {
  data: iso(ultimaQuinta), tipo: 'Falha de equipamento', gravidade: 'moderada', alunoId: 'aluno-06', alunoNome: nomeDe('aluno-06'),
  local: 'Represa Laranja Doce (fictício)', descricao: 'Vazamento no 1º estágio do regulador do cilindro 7.', providencias: 'Regulador recolhido para manutenção.',
  status: 'aberta', registradoPor: instrutor.uid, registradoPorNome: instrutor.nome, criadoEm: agora()
})
const cangas = []
for (let i = 0; i < ativos.length; i += 2) cangas.push({ numero: cangas.length + 1, alunos: [ativos[i].id, ativos[i + 1]?.id].filter(Boolean) })
const missoes = {
  'Chefe de turma': ['aluno-08'], 'Financeiro / compras': ['aluno-04'], 'P. de segurança e P. de aula': ['aluno-14'],
  'Controle de frequência': ['aluno-10'], [MISSAO_KIT_APH]: ['aluno-01', 'aluno-02'], 'Transporte / viatura': ['aluno-06'],
  'Alimentação / previsão de rancho': ['aluno-11'], Materiais: ['aluno-03', 'aluno-13']
}
ativos.slice(0, 12).forEach((a, i) => {
  const itens = {}
  ;['Fardamento completo e reserva', 'Touca amarela e óculos de natação', '4 mosquetões', 'Carretilha de mergulho', 'Apito de segurança', 'Lanterna de cabeça']
    .slice(0, 3 + (i % 4))
    .forEach((item) => (itens[item] = true))
  put(`turmas/${T}/enxoval/${a.id}`, { itens, atualizadoPor: monitor.uid, atualizadoPorNome: monitor.nome, atualizadoEm: agora() })
})

put(`turmas/${T}`, {
  nome: 'CMAut Turma de Teste', local: '14º GB – Presidente Prudente', inicio: iso(inicio), fim: iso(fim),
  limiteFaltas: 5, status: 'ativa', curriculo: CEP_2011, criadoEm: ts(iso(inicio), '07:00'),
  seguranca: segurancaPadrao, cangas, missoes, questionarioAberto: false
})

// ---------- Progressão (mesmo cálculo do app) ----------
const temposPorAtividade = Object.fromEntries(atividades.map((a) => [a.id, a.tempos]))
for (const a of alunos) {
  const doAluno = avaliacoes.filter((x) => x.alunoId === a.id)
  const resumo = calcularProgressao({
    fases,
    avaliacoes: doAluno,
    mergulhos: mergulhos.filter((m) => m.alunoId === a.id && m.status === 'validado'),
    liberacoes: a.liberacoes
  })
  resumo.frequencia = contarFrequencia(frequencias, a.id, temposPorAtividade)
  resumo.notas = calcularNotas(doAluno, CEP_2011.materias)
  resumo.atualizadoEm = agora()
  const { id: aid, ...dados } = a
  put(`turmas/${T}/alunos/${aid}`, { ...dados, criadoEm: ts(iso(inicio), '07:00'), resumoProgressao: resumo })
}

// ---------- SQL ----------
const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const hash = execFileSync('php', ['-r', `echo password_hash(${JSON.stringify(SENHA)}, PASSWORD_DEFAULT);`]).toString()
const agoraS = Math.floor(Date.now() / 1000)
const linhas = [
  'SET NAMES utf8mb4;',
  'START TRANSACTION;',
  `DELETE FROM documentos WHERE caminho = ${q(`turmas/${T}`)} OR caminho LIKE ${q(`turmas/${T}/%`)};`,
  `DELETE FROM documentos WHERE caminho LIKE 'saude/aluno-%' OR caminho LIKE 'usuarios/teste-%';`,
  `DELETE FROM sessoes WHERE uid LIKE 'teste-%';`,
  `DELETE FROM contas WHERE uid LIKE 'teste-%';`
]
for (const u of usuarios) {
  linhas.push(`INSERT INTO contas (uid, email, senha_hash, deve_trocar_senha, criado_em, atualizado_em) VALUES (${q(u.uid)}, ${q(u.email)}, ${q(hash)}, 0, ${agoraS}, ${agoraS});`)
}
for (const [caminho, dados] of docs) {
  const limpo = JSON.parse(JSON.stringify(dados))
  const i = caminho.lastIndexOf('/')
  linhas.push(`INSERT INTO documentos (caminho, colecao, id, dados, atualizado_em) VALUES (${q(caminho)}, ${q(caminho.slice(0, i))}, ${q(caminho.slice(i + 1))}, ${q(JSON.stringify(limpo))}, ${Date.now()});`)
}
linhas.push('COMMIT;')

const r = spawnSync('docker', ['exec', '-i', CONTAINER, 'mysql', '-ucmaut', '-pcmaut-dev', '--default-character-set=utf8mb4', 'cmaut'], { input: linhas.join('\n') })
if (r.status !== 0) {
  console.error(r.stderr.toString())
  console.error('Falha ao gravar. O ambiente está no ar? (npm run ambiente)')
  process.exit(1)
}

const contar = (prefixo) => [...docs.keys()].filter((k) => k.startsWith(`turmas/${T}/${prefixo}/`)).length
console.log(`Turma de teste criada: "CMAut Turma de Teste", de ${iso(inicio)} a ${iso(fim)}`)
console.log(`  ${alunos.length} alunos (1 desligado), ${contar('atividades')} atividades, ${frequencias.length} chamadas, ${contar('mergulhos')} mergulhos, ${contar('avaliacoes')} avaliações`)
console.log('\nUsuários (senha teste1234):')
for (const u of usuarios) console.log(`  ${u.role.padEnd(10)} ${u.email}`)
console.log('  coordenação: coordenacao@cmaut.local (senha que você definiu; a turma já aparece para ela)')
