import { voltouDoIdioma } from '../idioma'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { aplicarBioma, aplicarTema, temaDoWindows } from './tema'
import { definirModo } from '../fundo/pausa'
import { modoInicial } from '../../../shared/animacaoRegras'
import { temaEfetivo, type TemaEfetivo } from '../../../shared/temaRegras'
import { urlDoFundo, type EscolhaFundo } from '../../../shared/fundoRegras'
import type { Aparencia, ErroTela, Screenshot } from '../../../shared/tipos'

// Área do app aberta agora: cada uma tem a própria cor de destaque.
export type Area = 'serv' | 'play'

interface ContextoAparencia {
  aparencia: Aparencia | null
  // Passo 53: o tema que a tela usa agora (Seguir o Windows já resolvido).
  tema: TemaEfetivo
  area: Area
  setArea: (area: Area) => void
  // Banner do Painel: a imagem do fundo do app (ou a antiga, só do banner, de antes da V4).
  fundoUrl: string | null
  // Fase V4: o fundo do app que vale agora (a imagem que não abriu volta para o bioma).
  fundoApp: EscolhaFundo | null
  // Fase V10: o fundo atrás das telas agora: o do servidor (nas telas dele) ou o do app.
  fundoVigente: EscolhaFundo | null
  // O fundo próprio da tela aberta (o do servidor ativo no ServSquare); null: vale o do app.
  definirFundoTela: (escolha: EscolhaFundo | null) => void
  // Fase V11: modo vitrine (Jogar e Painel sem o painel por cima do fundo), lembrado por área.
  // Passo 53: só no tema Minecraft (nos outros não há fundo para mostrar).
  vitrine: boolean
  definirVitrine: (ligada: boolean) => void
  imagemFalhou: () => void
  falhou: boolean
  // Avisos da migração dos fundos antigos (mostrados uma vez).
  avisosFundo: string[]
  fecharAvisosFundo: () => void
  // Prints do Minecraft (mais recentes primeiro): galeria do fundo e imagens dos cards.
  screenshots: Screenshot[]
  // O Windows pediu menos movimento: as animações ficam reduzidas mesmo com o interruptor desligado.
  windowsReduzAnimacoes: boolean
  erro: ErroTela | null
  // jaSalvar: grava sem esperar o atraso (respostas de um clique, como a oferta do tema).
  mudar: (mudancas: Partial<Omit<Aparencia, 'fundo'>>, jaSalvar?: boolean) => void
  usarScreenshot: (nome: string) => Promise<string | null>
}

const Contexto = createContext<ContextoAparencia | null>(null)

const chaveVitrine = (a: Area): string => `hubsquare:vitrine:${a}`
function lerVitrine(a: Area): boolean {
  try {
    return localStorage.getItem(chaveVitrine(a)) === '1'
  } catch {
    return false // sem armazenamento: começa com o painel
  }
}

// Carrega as preferências ao abrir o app e aplica o tema e o bioma.
const CHAVE_AREA = 'hubsquare:area'
function lerAreaDaSessao(): Area {
  try {
    return sessionStorage.getItem(CHAVE_AREA) === 'play' ? 'play' : 'serv'
  } catch {
    return 'serv'
  }
}

export function AparenciaProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [aparencia, setAparencia] = useState<Aparencia | null>(null)
  const [fundoAntigo, setFundoAntigo] = useState<string | null>(null)
  const [falhou, setFalhou] = useState<string | null>(null) // nome da imagem que não abriu
  const [avisosFundo, setAvisosFundo] = useState<string[]>([])
  const [screenshots, setScreenshots] = useState<Screenshot[]>([])
  const [erro, setErro] = useState<ErroTela | null>(null)
  // Fase I1: depois de trocar o idioma a tela recarrega e volta para a mesma área.
  const [area, setArea] = useState<Area>(() => (voltouDoIdioma ? lerAreaDaSessao() : 'serv'))
  useEffect(() => {
    try {
      sessionStorage.setItem(CHAVE_AREA, area)
    } catch {
      // sem armazenamento: volta para o ServSquare
    }
  }, [area])
  const [fundoTela, setFundoTela] = useState<EscolhaFundo | null>(null)
  const [vitrines, setVitrines] = useState(() => ({
    serv: lerVitrine('serv'),
    play: lerVitrine('play')
  }))
  function definirVitrine(ligada: boolean): void {
    setVitrines((v) => ({ ...v, [area]: ligada }))
    try {
      localStorage.setItem(chaveVitrine(area), ligada ? '1' : '0')
    } catch {
      // sem armazenamento: só não lembra na próxima abertura
    }
  }
  const salvarDepois = useRef<NodeJS.Timeout | undefined>(undefined)
  // O que mudou na tela e o processo principal ainda não confirmou.
  const pendente = useRef<Aparencia | null>(null)

  useEffect(() => {
    window.api.lerAparencia().then((r) => (r.ok ? setAparencia(r.valor) : setErro(r.erro)))
    window.api.lerFundo().then((r) => r.ok && setFundoAntigo(r.valor))
    window.api.avisosDeFundo().then(setAvisosFundo)
    window.api.listarScreenshots().then((r) => r.ok && setScreenshots(r.valor))
  }, [])

  // O fundo do app que vale agora: a imagem que não abriu fica de fora (vale o bioma).
  const semFalha = (e: EscolhaFundo | null): EscolhaFundo | null =>
    e?.tipo === 'imagem' && e.imagem === falhou ? null : e
  const fundoApp = semFalha(aparencia?.fundoApp ?? null)
  // Fase V10: nas telas de um servidor com fundo próprio, ele vem antes do fundo do app.
  const escolhido = fundoTela ?? aparencia?.fundoApp ?? null
  const fundoVigente = semFalha(escolhido)
  const imagemVigente = fundoVigente?.tipo === 'imagem' ? fundoVigente : null
  const fundoUrl = imagemVigente ? urlDoFundo(imagemVigente.imagem) : fundoTela ? null : fundoAntigo

  // Bioma do céu (tema Minecraft): o do servidor nas telas dele (Fase V10), senão o do app.
  useEffect(() => {
    if (!aparencia) return
    aplicarBioma(fundoTela?.tipo === 'bioma' ? fundoTela.bioma : aparencia.bioma)
  }, [aparencia, fundoTela])

  const windowsReduzAnimacoes = useWindowsReduzAnimacoes()
  const reduzir = windowsReduzAnimacoes || !!aparencia?.reduzirAnimacoes
  useEffect(() => {
    document.documentElement.toggleAttribute('data-reduzir-animacoes', reduzir)
  }, [reduzir])

  // Passo 53: o tema muda na hora, sem recarregar. Antes das preferências chegarem, fica o que o
  // main.tsx aplicou (o último usado).
  const windowsEscuro = useWindowsEscuro()
  const escolha = aparencia?.temaApp
  const tema: TemaEfetivo = escolha
    ? temaEfetivo(escolha, windowsEscuro)
    : ((document.documentElement.dataset.tema as TemaEfetivo | undefined) ?? temaDoWindows())
  const primeira = useRef(true)
  useEffect(() => {
    if (!escolha) return
    aplicarTema(tema, escolha, !primeira.current && !reduzir)
    primeira.current = false
  }, [escolha, tema, reduzir])

  // Animação do fundo (Fase V2): a escolhida, ou leve quando o Windows (ou o app) pede menos movimento.
  useEffect(() => {
    if (aparencia) definirModo(modoInicial(aparencia.animacaoFundo, reduzir))
  }, [aparencia, reduzir])

  async function salvar(): Promise<void> {
    const nova = pendente.current
    if (!nova) return
    const r = await window.api.salvarAparencia(nova)
    if (pendente.current === nova) pendente.current = null
    setErro(r.ok ? null : r.erro)
  }

  // Fechar o app ou recarregar a tela antes da gravação: grava na hora, e a tela espera.
  useEffect(() => {
    const aoSair = (): void => {
      clearTimeout(salvarDepois.current)
      if (pendente.current) window.api.salvarAparenciaAoSair(pendente.current)
      pendente.current = null
    }
    window.addEventListener('beforeunload', aoSair)
    return () => window.removeEventListener('beforeunload', aoSair)
  }, [])

  function mudar(mudancas: Partial<Omit<Aparencia, 'fundo'>>, jaSalvar = false): void {
    if (!aparencia) return
    const nova = { ...aparencia, ...mudancas }
    setAparencia(nova) // aparece na hora
    // Salva só quando o usuário para de mexer (a barra e o seletor de cor mudam muito rápido).
    pendente.current = nova
    clearTimeout(salvarDepois.current)
    if (jaSalvar) void salvar()
    else salvarDepois.current = setTimeout(() => void salvar(), 300)
  }

  // Print do jogo: guardado na pasta de fundos; devolve o nome para a tela usar.
  async function usarScreenshot(nome: string): Promise<string | null> {
    const r = await window.api.usarScreenshotComoFundo(nome)
    if (!r.ok) {
      setErro(r.erro)
      return null
    }
    setErro(null)
    return r.valor
  }

  return (
    <Contexto.Provider
      value={{
        aparencia,
        tema,
        area,
        setArea,
        fundoUrl,
        fundoApp,
        fundoVigente,
        definirFundoTela: setFundoTela,
        vitrine: tema === 'minecraft' && vitrines[area],
        definirVitrine,
        imagemFalhou: () => imagemVigente && setFalhou(imagemVigente.imagem),
        falhou: !!falhou && escolhido?.tipo === 'imagem' && escolhido.imagem === falhou,
        avisosFundo,
        fecharAvisosFundo: () => setAvisosFundo([]),
        screenshots,
        windowsReduzAnimacoes,
        erro,
        mudar,
        usarScreenshot
      }}
    >
      {children}
    </Contexto.Provider>
  )
}

// Windows escuro ou claro (prefers-color-scheme), para "Seguir o Windows". O processo principal
// deixa o nativeTheme em "system" nessa opção, então a consulta mostra o que o Windows usa.
function useWindowsEscuro(): boolean {
  const [escuro, setEscuro] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const consulta = matchMedia('(prefers-color-scheme: dark)')
    const mudou = (): void => setEscuro(consulta.matches)
    consulta.addEventListener('change', mudou)
    return () => consulta.removeEventListener('change', mudou)
  }, [])
  return escuro
}

// Acompanha o pedido do Windows de menos movimento (prefers-reduced-motion).
function useWindowsReduzAnimacoes(): boolean {
  const [pede, setPede] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const consulta = matchMedia('(prefers-reduced-motion: reduce)')
    const mudou = (): void => setPede(consulta.matches)
    consulta.addEventListener('change', mudou)
    return () => consulta.removeEventListener('change', mudou)
  }, [])
  return pede
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAparencia(): ContextoAparencia {
  const contexto = useContext(Contexto)
  if (!contexto) throw new Error('useAparencia precisa estar dentro do AparenciaProvider')
  return contexto
}
