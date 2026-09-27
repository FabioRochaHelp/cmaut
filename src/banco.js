// Camada de dados sobre a API PHP/MySQL, com a mesma interface do Firestore
// usada pelas telas (doc, collection, query, onSnapshot, writeBatch...).
//
// - Leituras: "ler" (documento) e "consultar" (coleção com filtros de igualdade,
//   ordenação e limite). As regras de acesso são aplicadas no servidor.
// - Tempo real: onSnapshot consulta o servidor periodicamente (todas as
//   assinaturas numa única requisição) e logo após cada gravação feita aqui.
// - Sem conexão: as telas mostram os últimos dados recebidos (cache local) e
//   as gravações ficam numa fila no aparelho, enviada quando o sinal volta.
import { chamar, erroApi } from './api'

export const db = Object.freeze({ tipo: 'banco' })

const INTERVALO_ATUALIZACAO = 15000

// ---------- Valores ----------

export class Timestamp {
  constructor(ms) {
    this.ms = Number(ms)
  }
  static now() {
    return new Timestamp(Date.now())
  }
  static fromDate(data) {
    return new Timestamp(data.getTime())
  }
  static fromMillis(ms) {
    return new Timestamp(ms)
  }
  get seconds() {
    return Math.floor(this.ms / 1000)
  }
  toDate() {
    return new Date(this.ms)
  }
  toMillis() {
    return this.ms
  }
  valueOf() {
    return this.ms
  }
  toJSON() {
    return { __ts: this.ms }
  }
}

// Marcadores resolvidos pelo servidor
export const serverTimestamp = () => ({ __op: 'agora' })
export const deleteField = () => ({ __op: 'apagar' })
export const arrayUnion = (...valores) => ({ __op: 'unir', valores })
export const arrayRemove = (...valores) => ({ __op: 'remover', valores })

function decodificar(v) {
  if (Array.isArray(v)) return v.map(decodificar)
  if (v && typeof v === 'object') {
    const chaves = Object.keys(v)
    if (chaves.length === 1 && chaves[0] === '__ts') return new Timestamp(v.__ts)
    return Object.fromEntries(chaves.map((k) => [k, decodificar(v[k])]))
  }
  return v
}
const codificar = (dados) => JSON.parse(JSON.stringify(dados ?? {}))

// ---------- Referências ----------

function novoId() {
  const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(20)), (n) => c[n % c.length]).join('')
}

function partes(base, segmentos) {
  const inicio = base?.caminho ? base.caminho.split('/') : []
  for (const s of segmentos) {
    if (s === undefined || s === null || s === '') throw erroApi('invalid-argument', 'Caminho inválido.')
  }
  return [...inicio, ...segmentos.flatMap((s) => String(s).split('/'))]
}

class RefDocumento {
  constructor(caminho) {
    this.type = 'document'
    this.caminho = caminho
    this.path = caminho
    this.id = caminho.slice(caminho.lastIndexOf('/') + 1)
  }
  get parent() {
    return new RefColecao(this.caminho.slice(0, this.caminho.lastIndexOf('/')))
  }
}

class RefColecao {
  constructor(caminho) {
    this.type = 'collection'
    this.caminho = caminho
    this.path = caminho
    this.id = caminho.slice(caminho.lastIndexOf('/') + 1)
  }
}

export function collection(base, ...segmentos) {
  const p = partes(base, segmentos)
  if (p.length % 2 !== 1) throw erroApi('invalid-argument', 'Caminho de coleção inválido.')
  return new RefColecao(p.join('/'))
}

// doc(colecao) gera um id novo, como no Firestore
export function doc(base, ...segmentos) {
  const p = partes(base, segmentos)
  if (p.length % 2 === 1) p.push(novoId())
  return new RefDocumento(p.join('/'))
}

export const where = (campo, op, valor) => ({ tipo: 'where', campo, op, valor })
export const orderBy = (campo, direcao = 'asc') => ({ tipo: 'orderBy', campo, direcao })
export const limit = (n) => ({ tipo: 'limit', n })

export function query(alvo, ...restricoes) {
  const q =
    alvo.type === 'query'
      ? { ...alvo, filtros: [...alvo.filtros], ordem: [...alvo.ordem] }
      : { type: 'query', colecao: alvo.caminho, filtros: [], ordem: [], limite: null }
  for (const r of restricoes) {
    if (r.tipo === 'where') q.filtros.push([r.campo, r.op, codificar({ v: r.valor }).v ?? null])
    else if (r.tipo === 'orderBy') q.ordem.push([r.campo, r.direcao])
    else if (r.tipo === 'limit') q.limite = r.n
  }
  return q
}

function pedidoDe(alvo) {
  if (alvo.type === 'document') return { acao: 'ler', caminho: alvo.caminho }
  const q = alvo.type === 'query' ? alvo : query(alvo)
  return { acao: 'consultar', colecao: q.colecao, filtros: q.filtros, ordem: q.ordem, limite: q.limite }
}

// ---------- Resultados ----------

class InstantaneoDocumento {
  constructor(ref, bruto) {
    this.ref = ref
    this.id = ref.id
    this._bruto = bruto ?? null
  }
  exists() {
    return this._bruto !== null
  }
  data() {
    return this._bruto === null ? undefined : decodificar(this._bruto)
  }
}

class InstantaneoConsulta {
  constructor(docs) {
    this.docs = docs
    this.size = docs.length
    this.empty = docs.length === 0
  }
  forEach(fn) {
    this.docs.forEach(fn)
  }
}

function montar(alvo, resultado) {
  if (alvo.type === 'document') return new InstantaneoDocumento(alvo, resultado?.dados)
  return new InstantaneoConsulta((resultado || []).map((r) => new InstantaneoDocumento(new RefDocumento(r.caminho), r.dados)))
}

export async function getDoc(ref) {
  return montar(ref, await chamar('ler', { caminho: ref.caminho }))
}

export async function getDocs(alvo) {
  const { acao, ...pedido } = pedidoDe(alvo)
  return montar(alvo, await chamar(acao, pedido))
}

// ---------- Cache local (últimos dados recebidos, para uso sem conexão) ----------

let prefixoCache = 'cmaut:cache:anonimo'
const cache = new Map()
let salvarCacheAgendado = null

export function definirUsuarioLocal(uid) {
  prefixoCache = `cmaut:cache:${uid || 'anonimo'}`
  cache.clear()
  try {
    const salvo = JSON.parse(localStorage.getItem(prefixoCache) || '{}')
    for (const [k, v] of Object.entries(salvo)) cache.set(k, v)
  } catch {
    // cache indisponível (modo privado, armazenamento cheio): segue sem ele
  }
}

function guardarNoCache(chave, resultado) {
  cache.set(chave, resultado)
  clearTimeout(salvarCacheAgendado)
  salvarCacheAgendado = setTimeout(() => {
    try {
      localStorage.setItem(prefixoCache, JSON.stringify(Object.fromEntries(cache)))
    } catch {
      // armazenamento cheio: o cache fica só em memória
    }
  }, 1000)
}

// Remove dados e fila do aparelho (saída do sistema: aparelhos podem ser compartilhados)
export function limparDadosLocais() {
  cache.clear()
  clearTimeout(salvarCacheAgendado)
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('cmaut:'))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    // nada a limpar
  }
}

// ---------- Assinaturas (onSnapshot por consulta periódica) ----------

const ouvintes = new Set()
let agendado = null
let emCurso = false
let repetir = false
let relogio = null

function emitir(o, resultado) {
  const texto = JSON.stringify(resultado)
  if (texto === o.ultimo) return
  o.ultimo = texto
  o.proximo(montar(o.alvo, resultado))
}

async function atualizarOuvintes() {
  if (emCurso) {
    repetir = true
    return
  }
  const lista = [...ouvintes]
  if (!lista.length) return
  emCurso = true
  try {
    const chaves = [...new Set(lista.map((o) => o.chave))]
    const respostas = await chamar('lote', { pedidos: chaves.map((k) => lista.find((o) => o.chave === k).pedido) })
    chaves.forEach((chave, i) => {
      const r = respostas[i] || {}
      for (const o of lista) {
        if (o.chave !== chave || !o.ativo) continue
        if (r.erro) {
          if (!o.falhou) o.erro(erroApi(r.erro.code, r.erro.message))
          o.falhou = true
        } else {
          o.falhou = false
          guardarNoCache(chave, r.resultado)
          emitir(o, r.resultado)
        }
      }
    })
  } catch (e) {
    // Sem conexão: mantém os últimos dados; quem ainda não recebeu nada é avisado
    for (const o of lista) {
      if (o.ativo && o.ultimo === undefined && !o.falhou) {
        o.falhou = true
        o.erro(e)
      }
    }
  } finally {
    emCurso = false
    if (repetir) {
      repetir = false
      solicitarAtualizacao()
    }
  }
}

function solicitarAtualizacao() {
  if (agendado) return
  agendado = setTimeout(() => {
    agendado = null
    atualizarOuvintes()
  }, 0)
}

function iniciarRelogio() {
  if (relogio) return
  relogio = setInterval(() => {
    if (document.visibilityState === 'visible') atualizarOuvintes()
  }, INTERVALO_ATUALIZACAO)
  window.addEventListener('focus', solicitarAtualizacao)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') solicitarAtualizacao()
  })
  window.addEventListener('online', () => {
    enviarFila()
    solicitarAtualizacao()
  })
}

export function onSnapshot(alvo, proximo, erro) {
  const pedido = pedidoDe(alvo)
  const chave = JSON.stringify(pedido)
  const o = { alvo, pedido, chave, proximo, erro: erro || ((e) => console.error(e)), ultimo: undefined, falhou: false, ativo: true }
  ouvintes.add(o)
  if (cache.has(chave)) emitir(o, cache.get(chave))
  solicitarAtualizacao()
  iniciarRelogio()
  return () => {
    o.ativo = false
    ouvintes.delete(o)
  }
}

// ---------- Gravação ----------

const CHAVE_FILA = 'cmaut:fila'
const aguardando = new Map() // id do item da fila => { resolve, reject }
let aoRecusarSincronizacao = (e) => console.error(e)

// Aviso para gravações feitas sem conexão e recusadas pelo servidor ao sincronizar
export function aoFalharSincronizacao(fn) {
  aoRecusarSincronizacao = fn
}

function lerFila() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_FILA) || '[]')
  } catch {
    return []
  }
}
function salvarFila(fila) {
  try {
    localStorage.setItem(CHAVE_FILA, JSON.stringify(fila))
  } catch {
    // sem armazenamento: a fila se perde ao recarregar a página
  }
}

let enviandoFila = false
export async function enviarFila() {
  if (enviandoFila || !navigator.onLine) return
  enviandoFila = true
  try {
    let fila = lerFila()
    while (fila.length) {
      const item = fila[0]
      try {
        await chamar('gravar', { ops: item.ops })
        aguardando.get(item.id)?.resolve()
      } catch (e) {
        if (e.code === 'unavailable' || e.code === 'unauthenticated') break
        // Recusado pelas regras: descarta e avisa
        if (aguardando.has(item.id)) aguardando.get(item.id).reject(e)
        else aoRecusarSincronizacao(e)
      }
      aguardando.delete(item.id)
      fila = lerFila().filter((x) => x.id !== item.id)
      salvarFila(fila)
    }
  } finally {
    enviandoFila = false
    solicitarAtualizacao()
  }
}

export function gravacoesPendentes() {
  return lerFila().length
}

async function enviar(ops) {
  if (!navigator.onLine) {
    const id = novoId()
    salvarFila([...lerFila(), { id, ops, em: Date.now() }])
    return new Promise((resolve, reject) => aguardando.set(id, { resolve, reject }))
  }
  await chamar('gravar', { ops })
  solicitarAtualizacao()
}

const opSet = (ref, dados, opcoes = {}) => ({ tipo: 'set', caminho: ref.caminho, dados: codificar(dados), merge: Boolean(opcoes.merge) })
const opUpdate = (ref, dados) => ({ tipo: 'update', caminho: ref.caminho, dados: codificar(dados) })
const opDelete = (ref) => ({ tipo: 'delete', caminho: ref.caminho })

export const setDoc = (ref, dados, opcoes) => enviar([opSet(ref, dados, opcoes)])
export const updateDoc = (ref, dados) => enviar([opUpdate(ref, dados)])
export const deleteDoc = (ref) => enviar([opDelete(ref)])

export async function addDoc(colecao, dados) {
  const ref = doc(colecao)
  await setDoc(ref, dados)
  return ref
}

// Lote atômico: o servidor aplica todas as operações ou nenhuma
export function writeBatch() {
  const ops = []
  const lote = {
    set: (ref, dados, opcoes) => (ops.push(opSet(ref, dados, opcoes)), lote),
    update: (ref, dados) => (ops.push(opUpdate(ref, dados)), lote),
    delete: (ref) => (ops.push(opDelete(ref)), lote),
    commit: () => (ops.length ? enviar(ops) : Promise.resolve())
  }
  return lote
}

// Transação: lê, prepara as gravações e envia tudo num lote atômico (exige conexão)
export async function runTransaction(_db, funcao) {
  const ops = []
  const tx = {
    get: getDoc,
    set: (ref, dados, opcoes) => (ops.push(opSet(ref, dados, opcoes)), tx),
    update: (ref, dados) => (ops.push(opUpdate(ref, dados)), tx),
    delete: (ref) => (ops.push(opDelete(ref)), tx)
  }
  const resultado = await funcao(tx)
  if (ops.length) {
    await chamar('gravar', { ops })
    solicitarAtualizacao()
  }
  return resultado
}
