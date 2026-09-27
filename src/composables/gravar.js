import { useUiStore } from '@/stores/ui'
import { traduzirErro } from '@/utils/erros'

// Grava pela API respeitando o modo offline.
// Com internet: aguarda a confirmação do servidor (e mostra erros de regra).
// Sem internet: a gravação fica na fila do aparelho e a tela não trava; se o
// servidor recusar depois (ex.: aptidão vencida), o aviso aparece ao reconectar.
export function useGravar() {
  const ui = useUiStore()

  async function gravar(operacao, { sucesso, offline } = {}) {
    const promessa = operacao()
    if (!navigator.onLine) {
      promessa.catch((e) => ui.avisar(`Registro recusado ao sincronizar: ${traduzirErro(e)}`, 'erro', 0))
      ui.avisar(offline || 'Salvo no aparelho. Será enviado quando houver conexão.', 'aviso')
      return true
    }
    try {
      await promessa
      if (sucesso) ui.avisar(sucesso)
      return true
    } catch (e) {
      console.error(e)
      ui.avisar(traduzirErro(e), 'erro')
      return false
    }
  }

  return { gravar }
}
