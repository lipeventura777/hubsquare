import { useEffect, useState } from 'react'
import type { ErroTela, EstadoJava } from '../../../shared/tipos'
import { t } from '../../../shared/i18n'
import { MensagemErro } from './MensagemErro'
import { GrupoConfig, LinhaConfig } from './ListaConfiguracoes'
import { Botao } from './ui'

// Passo 73: os Java que o app baixou, com o Atualizar quando há versão nova.
function useJavas(): EstadoJava[] {
  const [javas, setJavas] = useState<EstadoJava[]>([])
  useEffect(() => {
    let vivo = true
    let ultimo = 0
    const ler = (): void => {
      const pedido = ++ultimo
      // Uma resposta antiga que chega depois não passa por cima da nova.
      window.api.estadoJavas().then((r) => vivo && pedido === ultimo && r.ok && setJavas(r.valor))
    }
    ler()
    const parar = window.api.aoMudarJavas(ler)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return javas
}

function useAtualizar(familia: number): { erro: ErroTela | null; atualizar: () => void } {
  const [erro, setErro] = useState<ErroTela | null>(null)
  const atualizar = (): void => {
    setErro(null)
    window.api.atualizarJava(familia).then((r) => !r.ok && setErro(r.erro))
  }
  return { erro, atualizar }
}

// O que vai do lado direito: o botão, ou em que ponto a troca está.
function Situacao({
  java,
  atualizar
}: {
  java: EstadoJava
  atualizar: () => void
}): React.JSX.Element | null {
  if (java.situacao === 'baixando')
    return (
      <span role="status" className="text-secundario text-texto-suave">
        {t('java.baixando')}
      </span>
    )
  if (java.situacao === 'esperando')
    return (
      <span role="status" className="text-secundario font-semibold">
        {t('java.esperandoFechar')}
      </span>
    )
  if (!java.novaVersao) return null
  return (
    <Botao tamanho="pequeno" onClick={atualizar}>
      {t('java.atualizar')}
    </Botao>
  )
}

function textoDe(java: EstadoJava): string | null {
  if (java.situacao === 'esperando') return t('java.esperandoExplicacao')
  return java.novaVersao ? t('java.saiuVersaoNova', { familia: java.familia }) : null
}

function LinhaJava({ java }: { java: EstadoJava }): React.JSX.Element {
  const { erro, atualizar } = useAtualizar(java.familia)
  const texto = textoDe(java)
  return (
    <>
      <LinhaConfig
        testid={`java-${java.familia}`}
        rotulo={t('java.nome', { familia: java.familia })}
        explicacao={
          <>
            {java.versao && (
              <span className="tabular-nums">{t('java.versao', { versao: java.versao })}</span>
            )}
            {texto && <p className="text-texto">{texto}</p>}
          </>
        }
      >
        <Situacao java={java} atualizar={atualizar} />
      </LinhaConfig>
      {erro && (
        <div className="py-4">
          <MensagemErro erro={erro} />
        </div>
      )}
    </>
  )
}

export function GrupoJava(): React.JSX.Element | null {
  const javas = useJavas()
  if (javas.length === 0) return null
  return (
    <GrupoConfig titulo={t('java.titulo')} id="Java">
      {javas.map((j) => (
        <LinhaJava key={j.familia} java={j} />
      ))}
    </GrupoConfig>
  )
}

// Na Saúde do servidor: só aparece quando há o que fazer com o Java dele.
export function AvisoJavaDoServidor({ familia }: { familia: number }): React.JSX.Element | null {
  const java = useJavas().find((j) => j.familia === familia)
  const { erro, atualizar } = useAtualizar(familia)
  const texto = java && textoDe(java)
  if (!java || !texto) return null
  return (
    <div className="col-span-full flex flex-col gap-2" data-testid="saude-java">
      <div className="flex flex-wrap items-center gap-3 border-t border-linha pt-3">
        <p className="min-w-[12rem] flex-1 text-secundario">{texto}</p>
        <Situacao java={java} atualizar={atualizar} />
      </div>
      {erro && <MensagemErro erro={erro} />}
    </div>
  )
}
