import { useEffect, useState } from 'react'
import type { ErroTela, EstadoDiscord } from '../../../shared/tipos'
import { linkDiscordValido } from '../../../shared/discordRegras'
import { rascunhoMudou } from '../../../shared/configuracoesRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { Aviso, Botao, CaixaSelecao, Campo, Interruptor } from '../componentes/ui'
import { GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo } from '../componentes/contextosConfiguracoes'
import { useMudancasPendentes } from '../estrutura/mudancasPendentes'
import { t } from '../../../shared/i18n'

type Rascunho = Pick<EstadoDiscord, 'ligado' | 'eventos' | 'incluirEndereco'>
const EVENTOS: { id: keyof EstadoDiscord['eventos']; rotulo: Parameters<typeof t>[0] }[] = [
  { id: 'ligou', rotulo: 'discord.evento.ligou' },
  { id: 'desligou', rotulo: 'discord.evento.desligou' },
  { id: 'caiu', rotulo: 'discord.evento.caiu' },
  { id: 'religou', rotulo: 'discord.evento.religou' }
]

// Passo 67 (B4): Configurações › Automação › Avisos no Discord. O link digitado fica só neste
// componente até salvar; depois a tela só sabe que existe um guardado.
export function AvisosDiscord(): React.JSX.Element | null {
  const [dados, setDados] = useState<EstadoDiscord | null>(null)
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [link, setLink] = useState('')
  const [apagar, setApagar] = useState(false)
  const [linkErrado, setLinkErrado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [testando, setTestando] = useState(false)
  const [teste, setTeste] = useState<'ok' | ErroTela | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const avisar = useAvisarSalvo()

  const base = (d: EstadoDiscord): Rascunho => ({
    ligado: d.ligado,
    eventos: d.eventos,
    incluirEndereco: d.incluirEndereco
  })
  const sujo =
    !!dados && !!rascunho && (rascunhoMudou(base(dados), rascunho) || link !== '' || apagar)
  useMudancasPendentes(sujo)

  useEffect(() => {
    void window.api.lerDiscord().then((r) => {
      if (!r.ok) return setErro(r.erro)
      setDados(r.valor)
      setRascunho(base(r.valor))
    })
  }, [])

  if (!dados || !rascunho) return erro ? <MensagemErro erro={erro} /> : null

  const linkDigitado = link.trim()
  const linkInvalido = linkDigitado !== '' && !linkDiscordValido(linkDigitado)
  const temLink = (dados.temLink && !apagar) || (linkDigitado !== '' && !linkInvalido)

  async function salvar(): Promise<void> {
    if (!rascunho) return
    if (linkInvalido) return setLinkErrado(true)
    setSalvando(true)
    setErro(null)
    const r = await window.api.salvarDiscord({
      ...rascunho,
      link: apagar ? '' : linkDigitado || null
    })
    setSalvando(false)
    if (!r.ok) return setErro(r.erro)
    setDados(r.valor)
    setRascunho(base(r.valor))
    setLink('')
    setApagar(false)
    avisar()
  }

  async function testar(): Promise<void> {
    if (linkInvalido) return setLinkErrado(true)
    setTestando(true)
    setTeste(null)
    const r = await window.api.testarDiscord(linkDigitado || null)
    setTestando(false)
    setTeste(r.ok ? 'ok' : r.erro)
    if (r.ok) setDados(r.valor)
  }

  const desfazer = (): void => {
    setRascunho(base(dados))
    setLink('')
    setApagar(false)
    setLinkErrado(false)
  }

  return (
    <GrupoConfig
      titulo={t('discord.titulo')}
      id="discord"
      ocupado={salvando}
      rodape={
        <>
          <Botao variante="primario" disabled={!sujo || salvando} onClick={() => void salvar()}>
            {salvando ? t('telaAutomacao.salvando') : t('telaAutomacao.salvar')}
          </Botao>
          {sujo && (
            <Botao onClick={desfazer} disabled={salvando}>
              {t('telaAutomacao.desfazer')}
            </Botao>
          )}
        </>
      }
    >
      <LinhaConfig
        testid="opcao-discord"
        rotulo={t('discord.ligar')}
        explicacao={t('discord.ligarDica')}
      >
        <Interruptor
          rotulo={t('discord.ligar')}
          ligado={rascunho.ligado}
          aoMudar={(v) => setRascunho({ ...rascunho, ligado: v })}
        />
      </LinhaConfig>
      <LinhaConfig rotulo={t('discord.link')} explicacao={t('discord.linkDica')} largo>
        <div className="flex flex-wrap items-center gap-3">
          <Campo
            type="password"
            autoComplete="off"
            spellCheck={false}
            aria-label={t('discord.link')}
            aria-invalid={linkErrado && linkInvalido}
            aria-errormessage="discord-link-erro"
            placeholder={
              dados.temLink && !apagar ? t('discord.linkGuardado') : t('discord.linkExemplo')
            }
            value={link}
            onChange={(e) => {
              setLink(e.target.value)
              setApagar(false)
              setTeste(null)
            }}
            onBlur={() => setLinkErrado(linkInvalido)}
            className="min-w-0 flex-1"
          />
          <Botao onClick={() => void testar()} disabled={!temLink || testando}>
            {testando ? t('discord.testando') : t('discord.testar')}
          </Botao>
          {dados.temLink && !apagar && !linkDigitado && (
            <Botao onClick={() => setApagar(true)}>{t('discord.apagarLink')}</Botao>
          )}
        </div>
        {linkErrado && linkInvalido && (
          <p id="discord-link-erro" className="pt-2 text-secundario text-perigo" role="alert">
            {t('discord.linkInvalido')}
          </p>
        )}
        {apagar && (
          <p className="pt-2 text-secundario text-texto-suave">{t('discord.linkVaiSair')}</p>
        )}
        {teste === 'ok' && (
          <div className="pt-3" role="status">
            <Aviso tipo="sucesso">{t('discord.testeOk')}</Aviso>
          </div>
        )}
        {teste && teste !== 'ok' && (
          <div className="pt-3">
            <MensagemErro erro={teste} />
          </div>
        )}
      </LinhaConfig>
      <LinhaConfig rotulo={t('discord.avisarQuando')} largo>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {EVENTOS.map((e) => (
            <CaixaSelecao
              key={e.id}
              marcada={rascunho.eventos[e.id]}
              aoMudar={(m) =>
                setRascunho({ ...rascunho, eventos: { ...rascunho.eventos, [e.id]: m } })
              }
            >
              {t(e.rotulo)}
            </CaixaSelecao>
          ))}
        </div>
      </LinhaConfig>
      <LinhaConfig
        rotulo={t('discord.endereco')}
        explicacao={t('discord.enderecoDica')}
        testid="opcao-discord-endereco"
      >
        <Interruptor
          rotulo={t('discord.endereco')}
          ligado={rascunho.incluirEndereco}
          aoMudar={(v) => setRascunho({ ...rascunho, incluirEndereco: v })}
        />
      </LinhaConfig>
      {(dados.falha || !dados.podeCifrar) && (
        <div className="flex flex-col gap-3 py-3">
          {dados.falha && (
            <Aviso tipo="atencao">{t('discord.falhou', { motivo: dados.falha })}</Aviso>
          )}
          {!dados.podeCifrar && <Aviso tipo="atencao">{t('discord.semCifra')}</Aviso>}
        </div>
      )}
      {erro && <MensagemErro erro={erro} />}
    </GrupoConfig>
  )
}
