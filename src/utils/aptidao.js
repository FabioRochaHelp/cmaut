import { diasAte, fmtTs } from './datas'

// Situação da aptidão médica a partir do documento aptidaoStatus
export function situacaoAptidao(a) {
  if (!a || !a.validade) return { codigo: 'sem', texto: 'Sem registro de aptidão', curto: 'Sem registro', ok: false }
  if (!a.apto) return { codigo: 'inapto', texto: 'Inapto pelo setor de saúde', curto: 'Inapto', ok: false }
  const dias = diasAte(a.validade)
  if (dias < 0) return { codigo: 'vencida', texto: `Aptidão vencida em ${fmtTs(a.validade)}`, curto: 'Vencida', ok: false }
  if (dias <= 15) {
    return {
      codigo: 'vencendo',
      texto: dias === 0 ? 'Aptidão vence hoje' : `Aptidão vence em ${dias} dia${dias > 1 ? 's' : ''}`,
      curto: `Vence em ${dias}d`,
      ok: true
    }
  }
  return { codigo: 'apto', texto: `Apto até ${fmtTs(a.validade)}`, curto: 'Apto', ok: true }
}
