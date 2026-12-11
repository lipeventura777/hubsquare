import { useEffect, useState } from 'react'
import type { ErroTela, PreviaDuplicar } from '../../../shared/tipos'
import type { Rota } from '../../../shared/navegacaoRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { tamanho as formatarTamanho } from '../componentes/formato'
import { Aviso, Dialogo } from '../componentes/ui'
import { recarregarEm } from '../estrutura/navegar'
import { t } from '../../../shared/i18n'

// Passo 65 (D): diálogo de "Duplicar". Mostra o nome, a porta, o tamanho da cópia e o espaço livre
// antes de criar. Com `abrirEm`, a cópia vira o servidor ativo e o app recarrega nessa tela
// ("Testar numa cópia antes"); sem ela, `aoDuplicar` recarrega a lista.
export function DialogoDuplicar({
  servidor,
  abrirEm,
  aoFechar,
  aoDuplicar
}: {
  servidor: { id: string; nome: string } | null
  abrirEm?: Rota
  aoFechar: () => void
  aoDuplicar?: () => void
}): React.JSX.Element {
  const [previa, setPrevia] = useState<PreviaDuplicar | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const id = servidor?.id

  useEffect(() => {
    if (!id) return
    let vivo = true
    window.api.previaDuplicar(id).then((r) => {
      if (!vivo) return
      if (r.ok) setPrevia(r.valor)
      else setErro(r.erro)
    })
    return () => {
      vivo = false
    }
  }, [id])

  function fechar(): void {
    if (ocupado) return
    setPrevia(null)
    setErro(null)
    aoFechar()
  }

  async function duplicar(): Promise<void> {
    if (!id) return
    setErro(null)
    setOcupado(true)
    const r = await window.api.duplicarServidor(id, !!abrirEm)
    setOcupado(false)
    if (!r.ok) return setErro(r.erro)
    if (abrirEm) return recarregarEm(abrirEm)
    setPrevia(null)
    aoFechar()
    aoDuplicar?.()
  }

  const semEspaco = !!previa && previa.livre < previa.tamanho
  return (
    <Dialogo
      aberto={servidor !== null}
      titulo={t('duplicar.titulo', { nome: servidor?.nome ?? '' })}
      aoCancelar={fechar}
      acao={{
        rotulo: ocupado
          ? t('duplicar.duplicando')
          : abrirEm
            ? t('duplicar.duplicarEAbrir')
            : t('duplicar.duplicar'),
        ocupado,
        desabilitado: !previa || semEspaco,
        aoClicar: duplicar
      }}
    >
      <div className="flex flex-col gap-3 text-meta" data-testid="dialogo-duplicar">
        {previa ? (
          <>
            <p>{t('duplicar.vaiCriar', { copia: previa.nome, porta: previa.porta })}</p>
            <p>
              {t('duplicar.tamanho', {
                tamanho: formatarTamanho(previa.tamanho),
                livre: formatarTamanho(previa.livre)
              })}
            </p>
            {abrirEm && <p>{t('duplicar.testarExplicacao')}</p>}
            {semEspaco && <Aviso tipo="atencao">{t('duplicar.semEspaco')}</Aviso>}
          </>
        ) : (
          !erro && <p className="text-muted">{t('duplicar.calculando')}</p>
        )}
        {erro && <MensagemErro erro={erro} />}
      </div>
    </Dialogo>
  )
}
