// Medidas de segurança do CEP para uma sessão de mergulho.
// Função pura: devolve avisos, não bloqueia o registro (decisão da
// coordenação: sessões reais fora do padrão continuam sendo registradas,
// com os avisos gravados no próprio mergulho).
//
// sessao = {
//   instrutores: [{ id, nome }], octopus: nome do instrutor com 2º estágio reserva,
//   assuntoId, ambiente, profundidadeMax (maior da sessão), alunos (qtd),
//   duplas (qtd), alunosSemDupla (qtd),
//   seguranca: { kitAph: [alunoIds], botes, comunicacao, hospital, camara,
//                transporte, mares, caboFundo }
// }

export const AMBIENTES_ABERTOS = ['aguas_abrigadas', 'represa', 'rio', 'mar']
export const MIN_INSTRUTORES = 2
export const MIN_INSTRUTORES_AMBIENTE_ABERTO = 4 // UD-05 e UD-06 (anotação "04 INSTR")
export const PROFUNDIDADE_CABO_FUNDO = 30
export const ALUNOS_POR_BOTE = 5

const UDS_QUATRO_INSTRUTORES = ['M2-UD05', 'M2-UD06']
const texto = (v) => String(v ?? '').trim()

export function avisosSeguranca(sessao = {}) {
  const instrutores = sessao.instrutores || []
  const s = sessao.seguranca || {}
  const qtdInstr = instrutores.length
  const aberto = AMBIENTES_ABERTOS.includes(sessao.ambiente)
  const avisos = []
  const avisar = (codigo, msg) => avisos.push({ codigo, texto: msg })

  if (qtdInstr < MIN_INSTRUTORES) {
    avisar('instrutores', `O CEP exige ao menos ${MIN_INSTRUTORES} instrutores por exercício (informados: ${qtdInstr}).`)
  }
  const ud = String(sessao.assuntoId || '').slice(0, 7)
  if (UDS_QUATRO_INSTRUTORES.includes(ud) && qtdInstr < MIN_INSTRUTORES_AMBIENTE_ABERTO) {
    avisar('instrutores_ud', `Exercícios da ${ud.slice(3)} preveem ${MIN_INSTRUTORES_AMBIENTE_ABERTO} instrutores (informados: ${qtdInstr}).`)
  }
  if (!texto(sessao.octopus) || !instrutores.some((i) => i.nome === sessao.octopus)) {
    avisar('octopus', 'Indique o instrutor que acompanha os alunos submerso com 2º estágio reserva (octopus).')
  }
  if ((s.kitAph || []).length < 2) {
    avisar('kit_aph', 'Designe a dupla de alunos responsável pelo kit de primeiros socorros (bolsa, prancha longa, maleta de O₂).')
  }
  if (!texto(s.comunicacao)) avisar('comunicacao', 'Informe os meios de comunicação (HT, VTR).')
  if (!texto(s.hospital)) avisar('hospital', 'Informe o local de socorro (hospital de referência).')

  if (aberto) {
    if (!texto(s.camara) || !texto(s.transporte)) {
      avisar('camara', 'Risco de barotrauma, doença descompressiva e embolia: informe o transporte e o local com câmara hiperbárica.')
    }
    const botesNecessarios = Math.ceil((Number(sessao.alunos) || 0) / ALUNOS_POR_BOTE)
    if ((Number(s.botes) || 0) < botesNecessarios) {
      avisar('botes', `Prever 1 embarcação de apoio para cada ${ALUNOS_POR_BOTE} alunos: ${botesNecessarios} para ${sessao.alunos} aluno(s).`)
    }
    if ((Number(sessao.alunosSemDupla) || 0) > 0) {
      avisar('duplas', 'Em ambiente aberto os alunos trabalham em duplas, ligados por cabo-guia: há aluno sem dupla.')
    }
    if (sessao.ambiente === 'mar' && !s.mares) avisar('mares', 'Consulte a tábua das marés.')
  }

  if ((Number(sessao.profundidadeMax) || 0) > PROFUNDIDADE_CABO_FUNDO) {
    const duplas = Number(sessao.duplas) || 0
    if (qtdInstr < duplas) {
      avisar(
        'profundo_instrutores',
        `Acima de ${PROFUNDIDADE_CABO_FUNDO} m cada dupla desce pelo cabo de fundo com ao menos um instrutor: ${duplas} dupla(s) e ${qtdInstr} instrutor(es).`
      )
    }
    if (!s.caboFundo) {
      avisar('cabo_fundo', `Acima de ${PROFUNDIDADE_CABO_FUNDO} m todos, inclusive os instrutores, descem ancorados ao cabo-guia com mosquetões.`)
    }
  }
  return avisos
}
