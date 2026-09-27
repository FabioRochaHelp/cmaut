import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useUiStore = defineStore('ui', () => {
  const avisos = ref([])
  let seq = 0

  function avisar(texto, tipo = 'sucesso', duracao = 4000) {
    const id = ++seq
    avisos.value.push({ id, texto, tipo })
    if (duracao) setTimeout(() => fechar(id), tipo === 'erro' ? duracao * 2 : duracao)
  }
  function fechar(id) {
    avisos.value = avisos.value.filter((a) => a.id !== id)
  }

  return { avisos, avisar, fechar }
})
