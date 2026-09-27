// Gestão de usuários feita pela coordenação direto no app. A API só permite
// estas operações ao perfil coordenador; o perfil de cada pessoa é o campo
// "role" em usuarios/{uid} e as credenciais ficam na tabela contas.
import { chamar } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { arrayRemove, arrayUnion, db, doc, getDoc, serverTimestamp, updateDoc, writeBatch } from '@/banco'

const PERFIS_EQUIPE = ['instrutor', 'monitor']

function erro(message) {
  return Object.assign(new Error(message), { code: 'validacao' })
}

export async function criarUsuario({ nome, email, senha, role, turmaId, alunoId }) {
  nome = (nome || '').trim()
  email = (email || '').trim().toLowerCase()
  if (!nome || !email) throw erro('Informe nome e e-mail.')
  if ((senha || '').length < 8) throw erro('A senha provisória precisa ter ao menos 8 caracteres.')
  const precisaTurma = PERFIS_EQUIPE.includes(role) || role === 'aluno'
  if (precisaTurma && !turmaId) throw erro('Selecione a turma.')

  let alunoRef = null
  if (role === 'aluno') {
    if (!alunoId) throw erro('Selecione o aluno.')
    alunoRef = doc(db, 'turmas', turmaId, 'alunos', alunoId)
    const aluno = await getDoc(alunoRef)
    if (!aluno.exists()) throw erro('Aluno não encontrado nesta turma.')
    if (aluno.data().uid) throw erro('Este aluno já tem acesso criado.')
  }

  // Cria a credencial (troca de senha obrigatória no primeiro acesso)
  const { uid } = await chamar('criarConta', { email, senha })
  const user = { uid }

  const batch = writeBatch(db)
  batch.set(doc(db, 'usuarios', user.uid), {
    nome,
    email,
    role,
    ativo: true,
    turmas: precisaTurma ? [turmaId] : [],
    turmaId: role === 'aluno' ? turmaId : null,
    alunoId: role === 'aluno' ? alunoId : null,
    criadoPor: useAuthStore().uid,
    criadoEm: serverTimestamp()
  })
  if (PERFIS_EQUIPE.includes(role)) {
    batch.set(doc(db, 'turmas', turmaId, 'equipe', user.uid), { nome, email, role, incluidoEm: serverTimestamp() })
  }
  if (alunoRef) batch.update(alunoRef, { uid: user.uid, email })
  await batch.commit()
  return user.uid
}

// Inclui (ou remove) instrutor/monitor da equipe de uma turma
export async function vincularEquipe(u, turmaId, remover = false) {
  if (!PERFIS_EQUIPE.includes(u.role)) throw erro('Apenas instrutores e monitores fazem parte da equipe de uma turma.')
  const batch = writeBatch(db)
  const equipeRef = doc(db, 'turmas', turmaId, 'equipe', u.id)
  const usuarioRef = doc(db, 'usuarios', u.id)
  if (remover) {
    batch.delete(equipeRef)
    batch.update(usuarioRef, { turmas: arrayRemove(turmaId) })
  } else {
    batch.set(equipeRef, { nome: u.nome, email: u.email, role: u.role, incluidoEm: serverTimestamp() })
    batch.update(usuarioRef, { turmas: arrayUnion(turmaId) })
  }
  await batch.commit()
}

// Sem ativo = true a API recusa o login e qualquer leitura ou gravação
export async function definirAtivo(u, ativo) {
  if (u.id === useAuthStore().uid) throw erro('Você não pode desativar a própria conta.')
  await updateDoc(doc(db, 'usuarios', u.id), { ativo: Boolean(ativo) })
}

// Senha provisória definida pela coordenação (não há envio de e-mail)
export async function redefinirSenha(u, senha) {
  if ((senha || '').length < 8) throw erro('A senha provisória precisa ter ao menos 8 caracteres.')
  await chamar('redefinirSenha', { uid: u.id, senha })
}
