import { ref, watchEffect, onScopeDispose } from 'vue'
import { onSnapshot } from '@/banco'

// Assina uma consulta/coleção reativa. A função fonte pode depender de
// estado reativo (ex.: turma selecionada) e retornar null para não assinar.
export function useColecao(fonte, mapear = (d) => ({ id: d.id, ...d.data() })) {
  const itens = ref([])
  const carregando = ref(true)
  const erro = ref(null)
  let parar = null

  watchEffect(() => {
    parar?.()
    parar = null
    const alvo = fonte()
    if (!alvo) {
      itens.value = []
      carregando.value = false
      return
    }
    carregando.value = true
    parar = onSnapshot(
      alvo,
      (s) => {
        itens.value = s.docs.map(mapear)
        carregando.value = false
        erro.value = null
      },
      (e) => {
        console.error(e)
        erro.value = e
        carregando.value = false
      }
    )
  })
  onScopeDispose(() => parar?.())
  return { itens, carregando, erro }
}
