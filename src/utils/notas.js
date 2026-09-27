// Rótulos das situações calculadas por calcularNotas (calculo/progressao.js)
export const SITUACOES_NOTA = {
  sem_nota: { curto: '—', texto: 'Sem nota lançada', classe: '' },
  dispensado: { curto: 'Dispensado', texto: 'Média 7 ou mais: dispensado da VF', classe: 'ok' },
  aguardando_vf: { curto: 'VF', texto: 'Média abaixo de 7: aguarda a VF', classe: 'atencao' },
  aprovado: { curto: 'Aprovado', texto: 'Aprovado após a VF', classe: 'ok' },
  reprovado: { curto: 'Reprovado', texto: 'Nota final abaixo de 5', classe: 'bloqueio' }
}

export function fmtNota(n) {
  return typeof n === 'number' ? n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) : '—'
}
