import { useState } from 'react'
import { t } from '../../../shared/i18n'
import type { ErroTela } from '../../../shared/tipos'
import { MensagemErro } from '../componentes/MensagemErro'
import { Botao } from '../componentes/ui'
import { CHAVE_AVISO_CRIACAO } from './criacao'

function ler(): ErroTela[] {
  try {
    const lista = JSON.parse(sessionStorage.getItem(CHAVE_AVISO_CRIACAO) ?? '[]') as ErroTela[]
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

// Passo 71b: o servidor nasceu, mas a configuração, a whitelist ou o mod falhou. O aviso vem da
// página Criar servidor pelo sessionStorage (sobrevive ao recarregar do app) e só sai quando a
// pessoa fecha.
export function AvisoDeCriacao(): React.JSX.Element | null {
  const [falhas, setFalhas] = useState<ErroTela[]>(ler)
  if (falhas.length === 0) return null
  return (
    <div
      data-testid="aviso-de-criacao"
      role="region"
      aria-label={t('criarServidor.avisoTitulo')}
      className="flex flex-col gap-3 pt-4"
    >
      <p className="text-corpo font-bold">{t('criarServidor.avisoTitulo')}</p>
      {falhas.map((f, i) => (
        <MensagemErro key={i} erro={f} />
      ))}
      <div>
        <Botao
          onClick={() => {
            try {
              sessionStorage.removeItem(CHAVE_AVISO_CRIACAO)
            } catch {
              // sem armazenamento: some só desta vez
            }
            setFalhas([])
          }}
        >
          {t('criarServidor.fecharAviso')}
        </Botao>
      </div>
    </div>
  )
}
