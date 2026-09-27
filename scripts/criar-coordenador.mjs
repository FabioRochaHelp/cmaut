// Cria (ou promove) o primeiro coordenador do sistema. Os demais usuários são
// criados pela tela Usuários e equipe; o script também atende saude e comando.
// O perfil vale pelo campo role em usuarios/{uid} (a custom claim é mantida
// só por compatibilidade, caso as Cloud Functions voltem a ser usadas).
//
// Uso:
//   1. Console Firebase > Configurações > Contas de serviço > Gerar nova chave privada
//      Salve o arquivo como scripts/chave-servico.json (já ignorado pelo git).
//   2. cd functions && npm install   (usa o firebase-admin das Functions)
//   3. node scripts/criar-coordenador.mjs email@dominio "Nome Completo" SenhaProvisoria123 [perfil]
//      perfil: coordenador (padrão), saude ou comando
//
// Se o e-mail já existir, o usuário apenas recebe o perfil (a senha não muda).
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp, cert } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore, FieldValue } = require('firebase-admin/firestore')

const [email, nome, senha, role = 'coordenador'] = process.argv.slice(2)
if (!email || !nome) {
  console.error('Uso: node scripts/criar-coordenador.mjs email "Nome" [senha] [coordenador|saude|comando]')
  process.exit(1)
}
if (!['coordenador', 'saude', 'comando'].includes(role)) {
  console.error('Perfil inválido. Use coordenador, saude ou comando.')
  process.exit(1)
}

const chave = JSON.parse(readFileSync(new URL('./chave-servico.json', import.meta.url)))
initializeApp({ credential: cert(chave) })
const auth = getAuth()
const db = getFirestore()

let user = await auth.getUserByEmail(email).catch(() => null)
if (!user) {
  if (!senha || senha.length < 8) {
    console.error('Informe uma senha provisória com ao menos 8 caracteres.')
    process.exit(1)
  }
  user = await auth.createUser({ email, password: senha, displayName: nome })
  console.log('Usuário criado:', user.uid)
}
await auth.setCustomUserClaims(user.uid, { role })
await db.doc(`usuarios/${user.uid}`).set(
  { nome, email, role, ativo: true, turmas: [], alunoId: null, criadoEm: FieldValue.serverTimestamp() },
  { merge: true }
)
console.log(`${email} agora tem o perfil ${role}. Faça login no sistema.`)
process.exit(0)
