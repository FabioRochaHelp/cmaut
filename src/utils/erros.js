const MENSAGENS = {
  'permission-denied':
    'A operação foi bloqueada pelas regras do sistema. Verifique seu perfil e, para mergulhos, se a aptidão médica do aluno está válida.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/user-disabled': 'Esta conta foi desativada pela coordenação.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/weak-password': 'A senha provisória é fraca demais. Use ao menos 8 caracteres.',
  unavailable: 'Serviço indisponível no momento. Tente novamente.'
}

export function traduzirErro(e) {
  if (!e) return 'Erro desconhecido.'
  const codigo = e.code || ''
  if (MENSAGENS[codigo]) return MENSAGENS[codigo]
  return e.message || 'Erro desconhecido.'
}
