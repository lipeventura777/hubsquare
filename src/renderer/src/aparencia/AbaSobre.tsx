import { Logo, Wordmark } from '../componentes/Logo'
import { useEffect, useState } from 'react'
import { t } from '../../../shared/i18n'
import { GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { Botao } from '../componentes/ui'
import { ApoiarProjeto } from './ApoiarProjeto'

// Fase I1: Sobre. Versão, licença, links públicos e o aviso da marca Minecraft.
// Os links aparecem como texto com "Copiar": o PlaySquare não abre links externos.
const REPOSITORIO = 'https://github.com/lipeventura777/hubsquare'
const LINKS: {
  chave:
    | 'sobre.repositorio'
    | 'sobre.licenca'
    | 'sobre.privacidade'
    | 'sobre.terceiros'
    | 'sobre.texturas'
  url: string
  texto?: 'sobre.creditoTexturas'
}[] = [
  { chave: 'sobre.repositorio', url: REPOSITORIO },
  { chave: 'sobre.licenca', url: `${REPOSITORIO}/blob/main/LICENSE` },
  { chave: 'sobre.privacidade', url: `${REPOSITORIO}/blob/main/PRIVACY.md` },
  { chave: 'sobre.terceiros', url: `${REPOSITORIO}/blob/main/THIRD_PARTY_NOTICES.md` },
  // Passo 76: crédito das texturas das cenas (CC BY-SA 4.0 pede autor, nome, licença e link).
  {
    chave: 'sobre.texturas',
    url: 'https://modrinth.com/resourcepack/pixel-perfection-legacy',
    texto: 'sobre.creditoTexturas'
  }
]

// Configurações › Ajuda e problemas › Sobre (Passo 57): versão, apoiar, links e o aviso da marca.
export function GrupoSobre(): React.JSX.Element {
  const [versao, setVersao] = useState('')
  const [copiado, setCopiado] = useState<string | null>(null)
  useEffect(() => {
    window.api.versaoDoApp().then(setVersao)
  }, [])

  return (
    <GrupoConfig titulo={t('sobre.titulo')} id="Sobre">
      <div className="flex items-center gap-3 py-4">
        <Logo tamanho={64} />
        <Wordmark className="text-titulo" />
      </div>
      <LinhaConfig
        testid="opcao-sobre"
        rotulo={t('sobre.versao', { versao })}
        explicacao={`${t('sobre.descricao')} ${t('sobre.fontes')}`}
      />
      <ApoiarProjeto />
      {LINKS.map((l) => (
        <LinhaConfig
          key={l.url}
          rotulo={t(l.chave)}
          explicacao={
            <>
              {l.texto && <span className="block">{t(l.texto)}</span>}
              <span className="break-all">{l.url}</span>
            </>
          }
        >
          <Botao
            tamanho="pequeno"
            onClick={() => {
              void navigator.clipboard.writeText(l.url)
              setCopiado(l.url)
            }}
          >
            {copiado === l.url ? t('sobre.copiado') : t('sobre.copiar')}
          </Botao>
        </LinhaConfig>
      ))}
      <p className="py-4 text-secundario font-bold text-texto-suave">{t('sobre.avisoMojang')}</p>
    </GrupoConfig>
  )
}
