// Escala de profundidade: fases mais avançadas, água mais escura
const PROFUNDIDADE = ['#9FD3E3', '#5BAFCB', '#2A86A8', '#155F80', '#0B3C5D']
const ESCURAS = new Set(['#2A86A8', '#155F80', '#0B3C5D'])

export function corFase(indice, total) {
  if (total <= 1) return PROFUNDIDADE[2]
  return PROFUNDIDADE[Math.round((indice * (PROFUNDIDADE.length - 1)) / (total - 1))]
}

export function corEscura(cor) {
  return ESCURAS.has(cor)
}

export function resumoCriterios(c = {}) {
  const partes = []
  if (c.notaMinima !== null && c.notaMinima !== undefined && c.notaMinima !== '') {
    partes.push(`nota mín. ${Number(c.notaMinima).toLocaleString('pt-BR')}`)
  }
  if (c.habilidades?.length) partes.push(`${c.habilidades.length} habilidade${c.habilidades.length > 1 ? 's' : ''}`)
  if (c.mergulhosMinimos) partes.push(`${c.mergulhosMinimos} mergulhos`)
  if (c.minutosFundoMinimos) partes.push(`${c.minutosFundoMinimos} min de fundo`)
  if (c.exerciciosObrigatorios?.length) {
    partes.push(`${c.exerciciosObrigatorios.length} exercício${c.exerciciosObrigatorios.length > 1 ? 's' : ''} do currículo`)
  }
  if (c.profundidadeMinima) partes.push(`profundidade de ${Number(c.profundidadeMinima).toLocaleString('pt-BR')} m`)
  return partes.length ? partes.join(', ') : 'Sem critérios definidos'
}
