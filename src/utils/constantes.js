export const PERFIS = {
  coordenador: 'Coordenação',
  instrutor: 'Instrutor',
  monitor: 'Monitor',
  saude: 'Saúde',
  comando: 'Comando',
  aluno: 'Aluno'
}

export const POSTOS = [
  'Soldado',
  'Cabo',
  '3º Sargento',
  '2º Sargento',
  '1º Sargento',
  'Subtenente',
  'Aspirante a Oficial',
  '2º Tenente',
  '1º Tenente',
  'Capitão',
  'Major',
  'Tenente-Coronel',
  'Coronel',
  'Outro'
]

export const AMBIENTES = {
  piscina: 'Piscina',
  aguas_abrigadas: 'Águas abrigadas',
  represa: 'Represa / lago',
  rio: 'Rio',
  mar: 'Mar'
}

// "teste" e "administracao" somam nas cargas de avaliação (6 h-a) e à
// disposição da administração escolar (10 h-a) do CEP
export const TIPOS_ATIVIDADE = {
  aula: 'Aula teórica',
  pratica_piscina: 'Prática em piscina',
  mergulho: 'Mergulho',
  teste: 'Avaliação (VC / VE / VF)',
  educacao_fisica: 'Treinamento físico',
  administracao: 'À disposição da administração',
  outro: 'Outro'
}

export const TIPOS_OCORRENCIA = [
  'Barotrauma',
  'Falha de equipamento',
  'Lesão',
  'Mal súbito',
  'Quase acidente',
  'Indisciplina',
  'Outro'
]

export const GRAVIDADES = { leve: 'Leve', moderada: 'Moderada', grave: 'Grave' }

export const STATUS_FASE = {
  concluida: 'Concluída',
  em_andamento: 'Em andamento',
  bloqueada: 'Bloqueada'
}

export const TIPOS_SANGUINEOS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

// Fases sugeridas a partir das UDs práticas do CEP (Equipamento Autônomo de
// Circuito Aberto). A teoria e a Ed. Física são acompanhadas pelas notas por
// matéria (Quadro de notas), não por fases. As fases são sequenciais.
const criterios = (c) => ({
  notaMinima: null,
  habilidades: [],
  mergulhosMinimos: 0,
  minutosFundoMinimos: 0,
  exerciciosObrigatorios: [],
  profundidadeMinima: 0,
  ...c
})

export const FASES_SUGERIDAS = [
  {
    nome: 'Ambiente controlado',
    descricao: 'UD-04 (32 h-a): adaptação em piscina e tanque, emergências, pista com obstáculos, roupa seca e teste de tanque.',
    criterios: criterios({
      habilidades: [
        'Adaptação em piscina e tanque',
        'Mergulho livre',
        'Emergências de mergulho (ETA, convulsão, intoxicação CO/CO₂, afogamento)',
        'Pista com obstáculos: piper e flange duplo (individual)',
        'Pista com obstáculos: piper e flange duplo (em dupla)',
        'Águas contaminadas e roupa seca',
        'Exercícios de busca',
        'Teste de tanque'
      ]
    })
  },
  {
    nome: 'Ambiente aberto',
    descricao: 'UD-05 (56 h-a): subida livre, flange a 5 m, reflutuação, noturno, profundo a 39 m, orientação e resgate.',
    criterios: criterios({
      habilidades: ['Subida livre a 5 m', 'Montagem de flange a 5 m e serrar madeira', 'Reflutuação', 'Resgate de mergulhador'],
      exerciciosObrigatorios: ['M2-UD05-A01', 'M2-UD05-A02', 'M2-UD05-A03', 'M2-UD05-A04', 'M2-UD05-A05', 'M2-UD05-A06'],
      profundidadeMinima: 39
    })
  },
  {
    nome: 'Procura – cadáver e objetos',
    descricao: 'UD-06 (24 h-a): procura com cabo submerso em dupla e operação de resgate de cadáver.',
    criterios: criterios({
      habilidades: ['Procura de objetos: varredura circular, semicircular e horizontal', 'Procura de cadáver e montagem de operação de resgate'],
      exerciciosObrigatorios: ['M2-UD06-A01', 'M2-UD06-A02']
    })
  }
]

// Missões da turma (aba "Cangas e missões" da planilha do curso)
export const MISSOES = [
  'Chefe de turma',
  'Financeiro / compras',
  'P. de segurança e P. de aula',
  'Controle de frequência',
  'Segurança / bolsa APH / O₂',
  'Transporte / viatura',
  'Alimentação / previsão de rancho',
  'Materiais'
]
// Missão cuja dupla preenche o kit de primeiros socorros no registro de mergulho
export const MISSAO_KIT_APH = 'Segurança / bolsa APH / O₂'

export const LIMITES_PELOTAO = { minimo: 8, maximo: 16 }

// Material individual (checklist de enxoval da planilha do curso)
export const ENXOVAL_PADRAO = [
  'Fardamento completo e reserva',
  'Uniforme de educação física completo e reserva',
  'Touca amarela e óculos de natação',
  'Lona ou saco de cadáver para exposição do material',
  'Saco de cadáver (exercício de packing)',
  '4 mosquetões',
  '4 cordins',
  'Sacola de arremesso',
  'Carretilha de mergulho',
  '2 kits de máscara, snorkel (com e sem válvula) e nadadeira',
  '2 roupas de neoprene longas (3 mm e 5 mm)',
  'Cinto de lastro e 15 kg de lastro',
  '2 cilindros com teste hidrostático em dia',
  'Relógio ou computador de mergulho',
  '2 kits de regulador completos',
  'Máscara full face',
  'Mosquetão de soltura rápida',
  'Cadeira arnês simples',
  'Frasco de Virkon',
  'Capacete de operação enchente',
  '2 coletes equilibradores',
  '2 facas de mergulho',
  '2 lanternas de mergulho (1 com strobo)',
  'Strobo ou 5 pulseiras de neon',
  'Kit de higiene pessoal',
  'Protetor solar e labial',
  'Apito de segurança',
  'Pilhas de reposição',
  'Lanterna de cabeça',
  'Cabo da vida laranja (6,5 m)',
  'O-rings (20 do cilindro, 10 da torneira) e pasta de silicone'
]

// Avaliação do corpo docente (CEP: questionário aplicado ao final do curso)
export const QUESTOES_DOCENTE = [
  { id: 'dominio', texto: 'Domínio do conteúdo' },
  { id: 'didatica', texto: 'Clareza e didática' },
  { id: 'seguranca', texto: 'Atenção à segurança nas atividades' },
  { id: 'relacionamento', texto: 'Relacionamento com os alunos' }
]
export const QUESTOES_CURSO = [
  { id: 'organizacao', texto: 'Organização do curso (horários, QTS, logística)' },
  { id: 'estrutura', texto: 'Locais e equipamentos das instruções' },
  { id: 'cargaHoraria', texto: 'Adequação da carga horária ao conteúdo' },
  { id: 'aplicabilidade', texto: 'Aplicabilidade ao serviço operacional' }
]
export const ESCALA_AVALIACAO = { 1: 'Ruim', 2: 'Regular', 3: 'Bom', 4: 'Muito bom', 5: 'Excelente' }
