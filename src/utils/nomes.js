// Nome de exibição militar: posto + nome de guerra
export function nomeAluno(a) {
  if (!a) return '—'
  const guerra = a.nomeGuerra || a.nome
  return a.posto && a.posto !== 'Outro' ? `${abreviarPosto(a.posto)} ${guerra}` : guerra
}

const ABREV = {
  Soldado: 'Sd',
  Cabo: 'Cb',
  '3º Sargento': '3º Sgt',
  '2º Sargento': '2º Sgt',
  '1º Sargento': '1º Sgt',
  Subtenente: 'Subten',
  'Aspirante a Oficial': 'Asp Of',
  '2º Tenente': '2º Ten',
  '1º Tenente': '1º Ten',
  Capitão: 'Cap',
  Major: 'Maj',
  'Tenente-Coronel': 'Ten Cel',
  Coronel: 'Cel'
}

export function abreviarPosto(p) {
  return ABREV[p] || p || ''
}

// Docente: "Cap Franco" (posto como cadastrado, sem o sufixo PM)
export function rotuloDocente(d) {
  if (!d) return '—'
  const posto = String(d.posto || '').replace(/\s*PM$/i, '').trim()
  const nome = d.nomeGuerra || d.nome || ''
  return posto ? `${posto} ${nome}` : nome
}
