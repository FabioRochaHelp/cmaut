import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { collection, db, doc, onSnapshot, orderBy, query } from '@/banco'
import { useAuthStore } from './auth'
import { corFase } from '@/utils/fases'
import { listaAssuntos } from '@/utils/curriculo'

// Estado compartilhado da turma selecionada: turma, fases, alunos,
// equipe e status de aptidão. Tudo em tempo real (onSnapshot).
export const useTurmaStore = defineStore('turma', () => {
  const auth = useAuthStore()

  const turmas = ref([])
  const turmaId = ref(localStorage.getItem('turmaId') || null)
  const turma = ref(null)
  const fasesBrutas = ref([])
  const alunos = ref([])
  const equipe = ref([])
  const docentesBrutos = ref([])
  const aptidoes = ref({})
  const carregando = ref(true)

  let pararTurmas = []
  let pararTurma = []
  let iniciado = false

  const fases = computed(() =>
    fasesBrutas.value.map((f, i, lista) => ({ ...f, indice: i, cor: corFase(i, lista.length) }))
  )
  const alunosAtivos = computed(() => alunos.value.filter((a) => a.situacao !== 'desligado'))
  // Corpo docente (com ou sem conta), ordenado pelo nome de guerra
  const docentes = computed(() =>
    [...docentesBrutos.value].sort((a, b) => (a.nomeGuerra || a.nome || '').localeCompare(b.nomeGuerra || b.nome || ''))
  )
  const instrutores = computed(() => equipe.value.filter((e) => e.role === 'instrutor'))
  // Currículo do CEP copiado para a turma (null em turmas antigas)
  const curriculo = computed(() => turma.value?.curriculo || null)
  const materias = computed(() => curriculo.value?.materias || [])
  const assuntos = computed(() => listaAssuntos(curriculo.value))
  const ehStaff = computed(() => auth.pode('coordenador', 'instrutor', 'monitor', 'comando'))

  function fase(id) {
    return fases.value.find((f) => f.id === id) || null
  }
  function materia(id) {
    return materias.value.find((m) => m.id === id) || null
  }
  function assunto(id) {
    return assuntos.value.find((a) => a.id === id) || null
  }
  function aluno(id) {
    return alunos.value.find((a) => a.id === id) || null
  }

  function parar(lista) {
    lista.forEach((fn) => fn())
    lista.length = 0
  }

  function assinar(lista, ref_, destino, mapear = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))) {
    lista.push(
      onSnapshot(
        ref_,
        (s) => (destino.value = mapear(s)),
        (e) => console.error('Falha ao ler', e)
      )
    )
  }

  function carregarTurmas() {
    parar(pararTurmas)
    turmas.value = []
    const p = auth.perfil
    if (!p) return

    if (['coordenador', 'comando', 'saude'].includes(p)) {
      assinar(pararTurmas, query(collection(db, 'turmas'), orderBy('inicio', 'desc')), turmas)
      return
    }
    // Instrutor, monitor e aluno: lê cada turma individualmente
    const ids = p === 'aluno' ? [auth.dados?.turmaId].filter(Boolean) : auth.dados?.turmas || []
    const mapa = new Map()
    ids.forEach((id) => {
      pararTurmas.push(
        onSnapshot(
          doc(db, 'turmas', id),
          (s) => {
            if (s.exists()) mapa.set(id, { id, ...s.data() })
            else mapa.delete(id)
            turmas.value = [...mapa.values()].sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''))
          },
          () => mapa.delete(id)
        )
      )
    })
  }

  function carregarTurmaAtual() {
    parar(pararTurma)
    turma.value = null
    fasesBrutas.value = []
    alunos.value = []
    equipe.value = []
    docentesBrutos.value = []
    aptidoes.value = {}
    const id = turmaId.value
    if (!id) {
      carregando.value = false
      return
    }
    carregando.value = true
    const base = doc(db, 'turmas', id)
    pararTurma.push(
      onSnapshot(
        base,
        (s) => {
          turma.value = s.exists() ? { id: s.id, ...s.data() } : null
          carregando.value = false
        },
        () => (carregando.value = false)
      )
    )
    assinar(pararTurma, query(collection(base, 'fases'), orderBy('ordem')), fasesBrutas)
    assinar(pararTurma, collection(base, 'docentes'), docentesBrutos)

    if (auth.perfil === 'aluno') {
      const meuId = auth.dados?.alunoId
      assinar(pararTurma, doc(base, 'alunos', meuId), alunos, (s) => (s.exists() ? [{ id: s.id, ...s.data() }] : []))
      assinar(pararTurma, doc(base, 'aptidaoStatus', meuId), aptidoes, (s) => (s.exists() ? { [s.id]: s.data() } : {}))
      return
    }
    assinar(pararTurma, query(collection(base, 'alunos'), orderBy('nome')), alunos)
    assinar(pararTurma, collection(base, 'aptidaoStatus'), aptidoes, (s) =>
      Object.fromEntries(s.docs.map((d) => [d.id, d.data()]))
    )
    assinar(pararTurma, collection(base, 'equipe'), equipe)
  }

  function selecionar(id) {
    turmaId.value = id
    if (id) localStorage.setItem('turmaId', id)
    else localStorage.removeItem('turmaId')
  }

  function iniciar() {
    if (iniciado) return
    iniciado = true
    watch(
      () => [auth.perfil, JSON.stringify(auth.dados?.turmas || []), auth.dados?.turmaId],
      carregarTurmas,
      { immediate: true }
    )
    // Garante que a turma selecionada exista na lista disponível
    watch(turmas, (lista) => {
      if (!lista.length) return
      if (!lista.some((t) => t.id === turmaId.value)) {
        const ativa = lista.find((t) => t.status !== 'encerrada') || lista[0]
        selecionar(ativa.id)
      }
    })
    watch(turmaId, carregarTurmaAtual, { immediate: true })
  }

  return {
    turmas,
    turmaId,
    turma,
    fases,
    alunos,
    alunosAtivos,
    equipe,
    docentes,
    instrutores,
    aptidoes,
    carregando,
    ehStaff,
    curriculo,
    materias,
    assuntos,
    fase,
    materia,
    assunto,
    aluno,
    selecionar,
    iniciar
  }
})
