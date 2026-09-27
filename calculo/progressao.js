// Cálculo da progressão do aluno por fase.
// Função pura (sem Firebase) para poder ser testada isoladamente.
//
// Regras:
//  - Fases são percorridas pela "ordem". Uma fase só pode ser concluída
//    se a anterior estiver concluída; caso contrário fica "bloqueada".
//  - Critérios da fase (todos opcionais):
//      notaMinima          cada disciplina teórica da fase precisa ter a
//                          melhor tentativa >= notaMinima
//      habilidades[]       cada habilidade precisa de ao menos um "apto"
//                          em avaliação prática da fase
//      mergulhosMinimos    mergulhos VALIDADOS na fase
//      minutosFundoMinimos soma do tempo de fundo validado na fase
//      exerciciosObrigatorios[] assuntos do currículo (assuntoId) com ao menos
//                          um mergulho validado do aluno (em qualquer fase)
//      profundidadeMinima  maior profundidade validada do aluno (qualquer fase)
//  - Fase sem nenhum critério só é concluída por liberação da coordenação.
//  - Liberação por exceção (aluno.liberacoes[faseId]) conclui a fase.

const normalizar = (s) => String(s || '').trim().toLowerCase()
const numero = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0)
const numeroOuNulo = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const arred = (v, casas = 2) => Math.round(v * 10 ** casas) / 10 ** casas
const media = (lista) => (lista.length ? lista.reduce((a, b) => a + b, 0) / lista.length : 0)

export function calcularProgressao({ fases = [], avaliacoes = [], mergulhos = [], liberacoes = {} }) {
  const ordenadas = [...fases].sort((a, b) => numero(a.ordem) - numero(b.ordem))
  const resultado = {}
  let anteriorConcluida = true
  let faseAtual = null

  const totais = {
    mergulhos: mergulhos.length,
    minutosFundo: mergulhos.reduce((s, m) => s + numero(m.tempoFundo), 0),
    profundidadeMax: mergulhos.reduce((s, m) => Math.max(s, numero(m.profundidadeMax)), 0)
  }

  for (const fase of ordenadas) {
    const c = fase.criterios || {}
    const avFase = avaliacoes.filter((a) => a.faseId === fase.id)

    // --- Teóricas: melhor nota por disciplina ---
    const melhores = new Map()
    for (const a of avFase) {
      if (a.tipo !== 'teorica' || typeof a.nota !== 'number') continue
      const chave = normalizar(a.titulo)
      const atual = melhores.get(chave)
      if (!atual || a.nota > atual.nota) melhores.set(chave, { titulo: a.titulo, nota: a.nota })
    }
    const disciplinas = [...melhores.values()]
    const notaMinima = numeroOuNulo(c.notaMinima)
    const mediaTeorica = disciplinas.length ? arred(media(disciplinas.map((d) => d.nota))) : null
    const disciplinasAbaixo =
      notaMinima === null ? [] : disciplinas.filter((d) => d.nota < notaMinima).map((d) => d.titulo)
    const teoricaOk = notaMinima === null || (disciplinas.length > 0 && disciplinasAbaixo.length === 0)

    // --- Práticas: habilidades com "apto" ---
    const aptas = new Set()
    for (const a of avFase) {
      if (a.tipo !== 'pratica') continue
      for (const item of a.itens || []) {
        if (item.resultado === 'apto') aptas.add(normalizar(item.habilidade))
      }
    }
    const exigidas = (c.habilidades || []).map((h) => String(h).trim()).filter(Boolean)
    const habilidadesPendentes = exigidas.filter((h) => !aptas.has(normalizar(h)))

    // --- Mergulhos validados da fase ---
    const mFase = mergulhos.filter((m) => m.faseId === fase.id)
    const qtdMergulhos = mFase.length
    const minutosFundo = mFase.reduce((s, m) => s + numero(m.tempoFundo), 0)
    const mergulhosMinimos = numero(c.mergulhosMinimos)
    const minutosFundoMinimos = numero(c.minutosFundoMinimos)

    // --- Exercícios do currículo e profundidade (mergulhos validados de todas as fases) ---
    const exerciciosExigidos = (c.exerciciosObrigatorios || []).filter(Boolean)
    const feitos = new Set(mergulhos.map((m) => m.assuntoId).filter(Boolean))
    const exerciciosPendentes = exerciciosExigidos.filter((e) => !feitos.has(e))
    const profundidadeMinima = numero(c.profundidadeMinima)
    const profundidadeOk = totais.profundidadeMax >= profundidadeMinima

    // --- Progresso (média das frações de cada critério definido) ---
    const partes = []
    if (notaMinima !== null) {
      partes.push(
        teoricaOk ? 1 : mediaTeorica === null ? 0 : Math.min(0.99, mediaTeorica / (notaMinima || 1))
      )
    }
    if (exigidas.length) partes.push((exigidas.length - habilidadesPendentes.length) / exigidas.length)
    if (mergulhosMinimos > 0) partes.push(Math.min(1, qtdMergulhos / mergulhosMinimos))
    if (minutosFundoMinimos > 0) partes.push(Math.min(1, minutosFundo / minutosFundoMinimos))
    if (exerciciosExigidos.length) partes.push((exerciciosExigidos.length - exerciciosPendentes.length) / exerciciosExigidos.length)
    if (profundidadeMinima > 0) partes.push(Math.min(1, totais.profundidadeMax / profundidadeMinima))

    const semCriterios = partes.length === 0
    const criteriosOk =
      !semCriterios &&
      teoricaOk &&
      habilidadesPendentes.length === 0 &&
      qtdMergulhos >= mergulhosMinimos &&
      minutosFundo >= minutosFundoMinimos &&
      exerciciosPendentes.length === 0 &&
      profundidadeOk
    const liberada = Boolean(liberacoes && liberacoes[fase.id])

    let status
    if (!anteriorConcluida) status = 'bloqueada'
    else if (criteriosOk || liberada) status = 'concluida'
    else status = 'em_andamento'

    const progresso = status === 'concluida' ? 1 : semCriterios ? 0 : arred(media(partes), 3)

    if (status === 'em_andamento' && !faseAtual) faseAtual = fase.id
    anteriorConcluida = status === 'concluida'

    resultado[fase.id] = {
      status,
      progresso,
      liberadaPorExcecao: liberada && !criteriosOk,
      semCriterios,
      mediaTeorica,
      disciplinas,
      disciplinasAbaixo,
      habilidadesPendentes,
      habilidadesConcluidas: exigidas.length - habilidadesPendentes.length,
      habilidadesExigidas: exigidas.length,
      mergulhos: qtdMergulhos,
      mergulhosMinimos,
      minutosFundo,
      minutosFundoMinimos,
      exerciciosPendentes,
      exerciciosExigidos: exerciciosExigidos.length,
      profundidadeMinima,
      profundidadeAtingida: totais.profundidadeMax
    }
  }

  const concluido = ordenadas.length > 0 && ordenadas.every((f) => resultado[f.id].status === 'concluida')

  return { fases: resultado, faseAtual, concluido, totais }
}

// Frequência em atividades e em horas-aula. temposPorAtividade dá o número de
// tempos (h-a) de cada atividade; sem ele, só as contagens são calculadas.
export function contarFrequencia(docsFrequencia, alunoId, temposPorAtividade = {}) {
  const f = { presencas: 0, faltas: 0, justificadas: 0, horasPresentes: 0, horasFaltas: 0, horasJustificadas: 0 }
  for (const d of docsFrequencia) {
    const v = d.registros?.[alunoId]
    const h = numero(temposPorAtividade[d.atividadeId])
    if (v === 'P') {
      f.presencas++
      f.horasPresentes += h
    } else if (v === 'F') {
      f.faltas++
      f.horasFaltas += h
    } else if (v === 'J') {
      f.justificadas++
      f.horasJustificadas += h
    }
  }
  return f
}

// O curso só é concluído com presença em ao menos 75% da carga horária total
// (CEP). Faltas justificadas também contam como ausência.
export const FREQUENCIA_MINIMA = 0.75

export function limiteAusencia(cargaTotal) {
  return Math.floor(numero(cargaTotal) * (1 - FREQUENCIA_MINIMA))
}

export function situacaoFrequencia(freq, cargaTotal) {
  const limite = limiteAusencia(cargaTotal)
  const ausencia = numero(freq?.horasFaltas) + numero(freq?.horasJustificadas)
  return { ausencia, limite, excedeu: limite > 0 && ausencia > limite, atencao: limite > 0 && ausencia >= limite * 0.75 }
}

// ---------- Notas por matéria (CEP) ----------
// Por matéria: VC = média das VCs, VE = média das VEs e média da matéria
// M = (VC + 2·VE) / 3 (só VC ou só VE: a que existir).
// M >= 7 dispensa da VF e é a nota final; abaixo disso a nota final é
// (M + VF) / 2. Aprovado com nota final >= 5. A VF é a única segunda chance.
export const NOTA_DISPENSA_VF = 7
export const NOTA_APROVACAO = 5
export const VERIFICACOES = ['VC', 'VE', 'VF']

export function calcularNotas(avaliacoes = [], materias = []) {
  const validas = avaliacoes.filter(
    (a) => a.tipo === 'teorica' && a.materiaId && VERIFICACOES.includes(a.verificacao) && typeof a.nota === 'number'
  )
  const ids = materias.length ? materias.map((m) => m.id) : [...new Set(validas.map((a) => a.materiaId))]
  const resultado = {}

  for (const id of ids) {
    const doMateria = validas.filter((a) => a.materiaId === id)
    const notasDe = (v) => doMateria.filter((a) => a.verificacao === v).map((a) => a.nota)
    const vcs = notasDe('VC')
    const ves = notasDe('VE')
    const vc = vcs.length ? arred(media(vcs)) : null
    const ve = ves.length ? arred(media(ves)) : null
    const m = vc !== null && ve !== null ? arred((vc + 2 * ve) / 3) : (vc ?? ve)
    // Só deve existir uma VF; havendo mais de uma, vale a mais recente
    const vfDoc = doMateria
      .filter((a) => a.verificacao === 'VF')
      .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')))[0]
    const vf = vfDoc ? vfDoc.nota : null

    let situacao
    let notaFinal = null
    if (m === null) situacao = 'sem_nota'
    else if (m >= NOTA_DISPENSA_VF) {
      situacao = 'dispensado'
      notaFinal = m
    } else if (vf === null) situacao = 'aguardando_vf'
    else {
      notaFinal = arred((m + vf) / 2)
      situacao = notaFinal >= NOTA_APROVACAO ? 'aprovado' : 'reprovado'
    }
    resultado[id] = { vc, ve, media: m, vf, notaFinal, situacao, verificacoes: doMateria.length }
  }

  const finais = ids.map((id) => resultado[id].notaFinal)
  const completo = ids.length > 0 && finais.every((n) => n !== null)
  return {
    materias: resultado,
    // Média geral: média simples das notas finais, só quando todas existem
    mediaGeral: completo ? arred(media(finais)) : null,
    reprovado: ids.some((id) => resultado[id].situacao === 'reprovado')
  }
}

// ---------- Situação final (ata de conclusão) ----------
// Aprovado: fases concluídas, nota final >= 5 em todas as matérias e
// ausência dentro de 25% da carga horária. Reprovado: nota final abaixo de 5
// em alguma matéria ou frequência insuficiente. Demais casos: pendente.
export function situacaoFinal(resumo, materias = [], cargaTotal = 0) {
  const pendencias = []
  const reprovacoes = []
  for (const m of materias) {
    const n = resumo?.notas?.materias?.[m.id]
    if (!n || n.situacao === 'sem_nota') pendencias.push(`Sem nota em ${m.nome}`)
    else if (n.situacao === 'aguardando_vf') pendencias.push(`Aguardando VF em ${m.nome}`)
    else if (n.situacao === 'reprovado') reprovacoes.push(`Nota final abaixo de ${NOTA_APROVACAO} em ${m.nome}`)
  }
  const freq = situacaoFrequencia(resumo?.frequencia, cargaTotal)
  if (freq.excedeu) reprovacoes.push(`Frequência abaixo de 75% (${freq.ausencia} h-a de ausência; máximo ${freq.limite})`)
  if (!resumo?.concluido) pendencias.push('Fases práticas não concluídas')

  const codigo = reprovacoes.length ? 'reprovado' : pendencias.length ? 'pendente' : 'aprovado'
  return { codigo, motivos: [...reprovacoes, ...pendencias] }
}
