// Currículo do CEP – Mergulho Autônomo (ESB, Despacho DEC-002/11/11).
// É copiado para o documento da turma (campo "curriculo") na criação, para
// que cada turma guarde a versão com que foi planejada.
// ch = carga horária em horas-aula (tempos de 45 min); docentes = número de
// docentes previsto para o assunto (coluna da QTS, anotação "04 INSTR").

const assunto = (id, nome, ch, docentes, pratico = false) => ({ id, nome, ch, docentes, pratico })

export const CEP_2011 = {
  versao: 'CEP 2011 – DEC-002/11/11',
  cargaTotal: 222,
  cargaAvaliacao: 6,
  cargaAdministracao: 10,
  materias: [
    {
      id: 'M1',
      numero: 1,
      nome: 'Medicina e Fisiologia do Mergulho',
      ch: 42,
      verificacoes: ['VC', 'VE'],
      uds: [
        {
          id: 'M1-UD01', numero: 1, nome: 'Princípios básicos da física no mergulho', ch: 4,
          assuntos: [
            assunto('M1-UD01-A01', 'História e desenvolvimento do mergulho; mergulho no Corpo de Bombeiros', 1, 1),
            assunto('M1-UD01-A02', 'Limitações do mergulho', 1, 1),
            assunto('M1-UD01-A03', 'Física: atmosfera, pressão, flutuabilidade, Arquimedes, leis dos gases', 2, 1)
          ]
        },
        {
          id: 'M1-UD02', numero: 2, nome: 'Noções elementares de anatomia e fisiologia', ch: 4,
          assuntos: [
            assunto('M1-UD02-A01', 'Medicina e fisiologia do mergulho', 2, 1),
            assunto('M1-UD02-A02', 'Condições do ambiente subaquático', 2, 1)
          ]
        },
        {
          id: 'M1-UD03', numero: 3, nome: 'Efeitos da pressão no organismo – acidentes de mergulho', ch: 10,
          assuntos: [
            assunto('M1-UD03-A01', 'Efeitos da pressão no organismo, alterações fisiológicas', 2, 1),
            assunto('M1-UD03-A02', 'Barotraumas, embolia, doença descompressiva, narcose, intoxicações, apagamento', 4, 1),
            assunto('M1-UD03-A03', 'Perigos ambientais, lesões provocadas por seres aquáticos', 2, 1),
            assunto('M1-UD03-A04', 'Mergulho em ambientes contaminados', 2, 1)
          ]
        },
        {
          id: 'M1-UD04', numero: 4, nome: 'Reanimação cardiopulmonar', ch: 2,
          assuntos: [assunto('M1-UD04-A01', 'Reconhecimento de vítima em parada cardíaca e exercício prático', 2, 2, true)]
        },
        {
          id: 'M1-UD05', numero: 5, nome: 'Métodos de descompressão e uso de tabelas de mergulho', ch: 10,
          assuntos: [
            assunto('M1-UD05-A01', 'Teoria da descompressão, pressão parcial, descompressão omitida e acelerada (O₂/Nitrox)', 2, 1),
            assunto('M1-UD05-A02', 'Computadores de mergulho', 2, 1),
            assunto('M1-UD05-A03', 'Tabelas de mergulho: limites, nitrogênio residual, descompressão na superfície', 6, 1)
          ]
        },
        {
          id: 'M1-UD06', numero: 6, nome: 'Tratamento hiperbárico', ch: 4,
          assuntos: [
            assunto('M1-UD06-A01', 'Métodos e tabelas de tratamento hiperbárico', 2, 2),
            assunto('M1-UD06-A02', 'Câmara de recompressão', 2, 2)
          ]
        },
        {
          id: 'M1-UD07', numero: 7, nome: 'Fundamentos de misturas (nitrox e trimix)', ch: 8,
          assuntos: [
            assunto('M1-UD07-A01', 'Histórico do ar enriquecido Nitrox', 1, 1),
            assunto('M1-UD07-A02', 'Uso de misturas nitrox e trimix, ajuste de mistura, O₂ integrado', 5, 2),
            assunto('M1-UD07-A03', 'Equipamentos e computador de mergulho com programação Nitrox', 2, 1)
          ]
        }
      ]
    },
    {
      id: 'M2',
      numero: 2,
      nome: 'Equipamento Autônomo de Circuito Aberto',
      ch: 128,
      verificacoes: ['VC', 'VE'],
      uds: [
        {
          id: 'M2-UD01', numero: 1, nome: 'Equipamentos de mergulho', ch: 6,
          assuntos: [
            assunto('M2-UD01-A01', 'Cilindros, registros, reguladores, lastro, máscara, snorkel, nadadeiras e instrumentos', 2, 2),
            assunto('M2-UD01-A02', 'Coletes equilibradores e roupas de mergulho', 2, 2),
            assunto('M2-UD01-A03', 'Máscaras full face, bússola, bottom timer, carretilhas e lanternas', 2, 2)
          ]
        },
        {
          id: 'M2-UD02', numero: 2, nome: 'Equipes de mergulho', ch: 4,
          assuntos: [
            assunto('M2-UD02-A01', 'Comando da equipe, preparação da faina e da equipe', 1, 2),
            assunto('M2-UD02-A02', 'Equipagem e conferência; equipe em terra ou embarcada', 2, 2),
            assunto('M2-UD02-A03', 'Comunicação e sinais (fonia, cabo, manuais, bandeiras, lanterna)', 1, 2)
          ]
        },
        {
          id: 'M2-UD03', numero: 3, nome: 'Métodos de procura', ch: 6,
          assuntos: [
            assunto('M2-UD03-A01', 'Procura com linha, varreduras, cabo de fundo, poitas, ímã e detecção', 4, 2),
            assunto('M2-UD03-A02', 'Side scan e uso de cães na busca de cadáver submerso', 2, 2)
          ]
        },
        {
          id: 'M2-UD04', numero: 4, nome: 'Exercícios em ambiente controlado', ch: 32,
          assuntos: [
            assunto('M2-UD04-A01', 'Adaptação em piscina e tanque', 4, 2, true),
            assunto('M2-UD04-A02', 'Exercícios de mergulho livre', 4, 2, true),
            assunto('M2-UD04-A03', 'Emergência de mergulho: ETA, convulsão, intoxicação CO/CO₂, afogamento', 4, 2, true),
            assunto('M2-UD04-A04', 'Pista com obstáculos submersos: piper e flange duplo', 8, 2, true),
            assunto('M2-UD04-A05', 'Mergulho em águas contaminadas e uso da roupa seca', 4, 2, true),
            assunto('M2-UD04-A06', 'Exercícios de busca', 4, 2, true),
            assunto('M2-UD04-A07', 'Teste de tanque', 4, 4, true)
          ]
        },
        {
          id: 'M2-UD05', numero: 5, nome: 'Exercícios em ambiente aberto (lagos, rios, represas e mar)', ch: 56,
          assuntos: [
            assunto('M2-UD05-A01', 'Subida livre a 5 metros', 8, 4, true),
            assunto('M2-UD05-A02', 'Flange sobre a cabeça e no fundo a 5 m; serrar madeira', 4, 4, true),
            assunto('M2-UD05-A03', 'Reflutuação e mergulho com roupa seca', 8, 4, true),
            assunto('M2-UD05-A04', 'Mergulho noturno', 4, 4, true),
            assunto('M2-UD05-A05', 'Mergulho profundo – 39 m', 12, 4, true),
            assunto('M2-UD05-A06', 'Orientação, barranco/costeira, embarcado, resgate de mergulhador, emergencial com EPR', 20, 4, true)
          ]
        },
        {
          id: 'M2-UD06', numero: 6, nome: 'Exercícios de procura – cadáver e objetos diversos', ch: 24,
          assuntos: [
            assunto('M2-UD06-A01', 'Procura de objetos com cabo submerso em dupla (circular, semicircular, horizontal)', 12, 4, true),
            assunto('M2-UD06-A02', 'Procura de cadáver com equipes; montagem de operação de resgate', 12, 4, true)
          ]
        }
      ]
    },
    {
      id: 'M3',
      numero: 3,
      nome: 'Educação Física Aplicada',
      ch: 36,
      verificacoes: ['VE'],
      uds: [
        {
          id: 'M3-UD01', numero: 1, nome: 'Ginástica geral', ch: 16,
          assuntos: [assunto('M3-UD01-A01', 'Exercícios aeróbicos e resistidos', 16, 1, true)]
        },
        {
          id: 'M3-UD02', numero: 2, nome: 'Formação corporal', ch: 20,
          assuntos: [
            assunto('M3-UD02-A01', 'Treinamento intervalado em terra e na água', 16, 1, true),
            assunto('M3-UD02-A02', 'Natação equipada (equipamento básico e autônomo)', 4, 1, true)
          ]
        }
      ]
    }
  ]
}

// Lista plana de assuntos com a matéria e a UD de cada um
export function listaAssuntos(curriculo) {
  const lista = []
  for (const m of curriculo?.materias || []) {
    for (const ud of m.uds || []) {
      for (const a of ud.assuntos || []) lista.push({ ...a, materia: m, ud })
    }
  }
  return lista
}

export function rotuloUd(ud) {
  return `UD-${String(ud.numero).padStart(2, '0')}`
}
