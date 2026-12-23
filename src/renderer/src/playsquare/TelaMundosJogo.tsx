import { useCallback, useEffect, useState } from 'react'
import type { ErroTela, Instalacao, Resultado } from '../../../shared/tipos'
import { tipoDaInstalacao, type MundoJogo } from '../../../shared/mundosJogoRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { dataHora, tamanho } from '../componentes/formato'
import { IconeMundos } from '../icones'
import { Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, EstadoVazio } from '../componentes/ui'
import { avisarModo } from '../estrutura/navegar'
import { transformarMundoEmServidor } from '../estrutura/criacao'
import { t } from '../../../shared/i18n'

// Passo 77: página da instalação › Mundos (DESIGN.md, 6.1.6). Os mundos do singleplayer em
// <pasta>/saves, uma linha por mundo. Tudo aqui só lê o mundo: o backup e o servidor usam uma cópia
// feita no processo principal, que confere antes se o jogo está fechado.
export function TelaMundosJogo({ instalacao }: { instalacao: Instalacao }): React.JSX.Element {
  const id = instalacao.id
  const [mundos, setMundos] = useState<MundoJogo[] | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null) // pasta do mundo em backup
  const [copiada, setCopiada] = useState<string | null>(null)
  const [jogoAberto, setJogoAberto] = useState(false)
  const [amigo, setAmigo] = useState<boolean | null>(null)

  const conferirJogo = useCallback(async (): Promise<void> => {
    const r = await window.api.jogoAbertoNaInstalacao(id)
    setJogoAberto(r.ok && r.valor)
  }, [id])

  const carregar = useCallback(async (): Promise<void> => {
    const r = await window.api.mundosDaInstalacao(id)
    if (r.ok) setMundos(r.valor)
    else setErro(r.erro)
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura da lista
    void carregar()
    void conferirJogo()
    window.api.estadoModo().then((r) => setAmigo(r.ok && r.valor.modo === 'amigo'))
  }, [carregar, conferirJogo])

  async function rodar<T>(
    acao: () => Promise<Resultado<T>>,
    feito: (v: T) => string | null
  ): Promise<void> {
    setErro(null)
    setAviso(null)
    const r = await acao()
    if (r.ok) setAviso(feito(r.valor))
    else setErro(r.erro)
    await conferirJogo()
  }

  async function backup(m: MundoJogo): Promise<void> {
    setOcupado(m.pasta)
    await rodar(
      () => window.api.backupDoMundo(id, m.pasta),
      (arquivo) => t('mundosJogo.backupFeito', { arquivo })
    )
    setOcupado(null)
  }

  async function copiarSemente(m: MundoJogo): Promise<void> {
    if (!m.semente) return
    await window.api.copiar(m.semente)
    setCopiada(m.pasta)
  }

  async function virarCompleto(): Promise<void> {
    const r = await window.api.escolherModoApp('completo')
    if (!r.ok) return setErro(r.erro)
    avisarModo(r.valor)
  }

  const origem = instalacao.origem
  const transformar = (m: MundoJogo): void =>
    transformarMundoEmServidor({
      instalacaoId: id,
      nomeInstalacao: instalacao.nome,
      pasta: m.pasta,
      nome: m.nome,
      tipo: tipoDaInstalacao(instalacao.loader),
      versao: instalacao.versao,
      modpack: origem.tipo === 'modpack' ? origem.nomePack : null
    })

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="coluna-pagina flex flex-col gap-4 py-8">
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-meta text-muted">{t('mundosJogo.explicacao')}</p>
          <Botao
            onClick={() =>
              void rodar(
                () => window.api.abrirBackupsDeMundos(id),
                () => null
              )
            }
          >
            {t('mundosJogo.abrirBackups')}
          </Botao>
        </div>
        {jogoAberto && <Aviso tipo="atencao">{t('mundosJogo.jogoAberto')}</Aviso>}
        {aviso && <Aviso tipo="sucesso">{aviso}</Aviso>}
        {erro && <MensagemErro erro={erro} />}
        {mundos === null ? (
          !erro && <Esqueleto linhas={3} />
        ) : !mundos.length ? (
          <EstadoVazio
            icone={<IconeMundos />}
            titulo={t('mundosJogo.nenhumMundo')}
            texto={t('mundosJogo.vazio')}
          />
        ) : (
          <ul aria-label={t('mundosJogo.lista')} className="flex flex-col gap-2">
            {mundos.map((m) => (
              <li
                key={m.pasta}
                data-testid="mundo-jogo"
                className="anim-item flex flex-wrap items-center gap-x-6 gap-y-3 border-2 border-linha bg-panel px-4 py-3"
              >
                <div className="flex min-w-[16rem] flex-1 flex-col gap-1">
                  <p className="truncate text-cartao font-bold" title={m.nome}>
                    {m.nome}
                  </p>
                  {m.lido ? (
                    <>
                      <p className="text-meta text-muted">
                        {[
                          m.versao && t('mundosJogo.versao', { versao: m.versao }),
                          m.modo && t(`mundosJogo.modo.${m.modo}`),
                          m.ultimoAcesso &&
                            t('mundosJogo.jogadoEm', { data: dataHora(m.ultimoAcesso) }),
                          tamanho(m.tamanho)
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <p className="flex flex-wrap items-center gap-2 text-meta">
                        <span className="text-muted">{t('mundosJogo.semente')}</span>
                        {m.semente ? (
                          <>
                            <code data-testid="semente" className="select-all font-mono">
                              {m.semente}
                            </code>
                            <Botao
                              tamanho="pequeno"
                              aria-label={t('mundosJogo.copiarSemente', { nome: m.nome })}
                              onClick={() => void copiarSemente(m)}
                            >
                              {copiada === m.pasta
                                ? t('mundosJogo.copiada')
                                : t('mundosJogo.copiar')}
                            </Botao>
                          </>
                        ) : (
                          <span className="text-muted">{t('mundosJogo.semSemente')}</span>
                        )}
                      </p>
                    </>
                  ) : (
                    <p className="text-meta text-perigo">{t('mundosJogo.naoDeuParaLer')}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Botao
                    tamanho="pequeno"
                    onClick={() =>
                      void rodar(
                        () => window.api.abrirPastaDoMundo(id, m.pasta),
                        () => null
                      )
                    }
                  >
                    {t('mundosJogo.abrirPasta')}
                  </Botao>
                  {m.lido && (
                    <Botao tamanho="pequeno" disabled={!!ocupado} onClick={() => void backup(m)}>
                      <span className={ocupado === m.pasta ? 'pontos' : ''}>
                        {ocupado === m.pasta
                          ? t('mundosJogo.fazendoBackup')
                          : t('mundosJogo.fazerBackup')}
                      </span>
                    </Botao>
                  )}
                  {m.lido && amigo === false && (
                    <Botao tamanho="pequeno" variante="primario" onClick={() => transformar(m)}>
                      {t('mundosJogo.transformar')}
                    </Botao>
                  )}
                </div>
                {m.lido && amigo && (
                  <div
                    data-testid="mundo-modo-amigo"
                    className="flex w-full flex-wrap items-center gap-3 border-t-2 border-linha pt-3"
                  >
                    <p className="min-w-0 flex-1 text-meta text-muted">
                      {t('mundosJogo.soNoCompleto')}
                    </p>
                    <Botao tamanho="pequeno" onClick={() => void virarCompleto()}>
                      {t('modoDoApp.tambemQueroHospedarServidores')}
                    </Botao>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
