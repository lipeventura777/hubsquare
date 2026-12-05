import { app } from 'electron'

// Passo 35: as variáveis dos testes só valem com o app fora do pacote. No .exe publicado
// (app.isPackaged) elas não existem, mesmo que alguém as defina no Windows.
// Os e2e abrem o app pela pasta do projeto (_electron.launch com a raiz), então isPackaged é false.
export function variavelDeTeste(
  nome: 'HUBSQUARE_DADOS' | 'HUBSQUARE_DOWNLOADS' | 'HUBSQUARE_TEMA_INICIAL'
): string | undefined {
  return app.isPackaged ? undefined : process.env[nome] || undefined
}
