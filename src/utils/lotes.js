import { writeBatch } from '@/banco'

// Lote de gravações. No Firestore as regras limitavam as leituras por lote e
// lotes grandes eram divididos; a API em PHP aplica o lote inteiro de forma
// atômica (até 500 operações). Mantido para não mudar as telas.
export function loteDividido() {
  return writeBatch()
}
