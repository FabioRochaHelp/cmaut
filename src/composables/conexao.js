import { ref, onMounted, onBeforeUnmount } from 'vue'

export function useConexao() {
  const online = ref(navigator.onLine)
  const atualizar = () => (online.value = navigator.onLine)
  onMounted(() => {
    window.addEventListener('online', atualizar)
    window.addEventListener('offline', atualizar)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('online', atualizar)
    window.removeEventListener('offline', atualizar)
  })
  return { online }
}
