import { useEffect, useRef, useState } from 'react'
import { NOMES_BIOMAS, type Bioma, type ErroTela, type ImagemFundo } from '../../../shared/tipos'
import { mesmaEscolha, urlDoFundo, type EscolhaFundo } from '../../../shared/fundoRegras'
import { CamadaFundo } from '../fundo/CamadaFundo'
import {
  AjustesImagem,
  escolhaDeImagem,
  GradeBiomas,
  GradeImagens,
  useImagensFundo
} from '../fundo/EscolherFundo'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { LinhaIdioma } from '../estrutura/EscolherIdioma'
import { CorpoDeConfiguracoes, GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { useAvisarSalvo, useIrAoGrupo } from '../componentes/contextosConfiguracoes'
import { Aviso, Botao, Dialogo, Interruptor, OpcaoRadio, Segmentado, Selo } from '../componentes/ui'
import { MODOS_ANIMACAO, modoInicial, type ModoAnimacao } from '../../../shared/animacaoRegras'
import {
  TAMANHOS_INTERFACE,
  type TamanhoInterface,
  type TemaApp,
  type TemaEfetivo
} from '../../../shared/temaRegras'
import { useAparencia } from './useAparencia'
import { t } from '../../../shared/i18n'

// Configurações › Aparência (Passo 57): as opções em linhas. Tema com as miniaturas embaixo,
// tamanho, fundo do tema Minecraft (as escolhas abrem embaixo da linha), animação do fundo,
// reduzir animações, logo e idioma. Tudo salva na hora.
export function SecaoAparencia({ grupo }: { grupo?: string }): React.JSX.Element {
  const { aparencia, erro, mudar, windowsReduzAnimacoes } = useAparencia()
  const avisar = useAvisarSalvo()
  const [fundoAberto, setFundoAberto] = useState(grupo === 'Fundo')
  useIrAoGrupo(grupo, !!aparencia)
  if (!aparencia) {
    return (
      <CorpoDeConfiguracoes>
        {erro ? <MensagemErro erro={erro} /> : <Esqueleto />}
      </CorpoDeConfiguracoes>
    )
  }
  const salvar = (m: Parameters<typeof mudar>[0]): void => {
    mudar(m)
    avisar()
  }
  const atual: EscolhaFundo = aparencia.fundoApp ?? { tipo: 'bioma', bioma: aparencia.bioma }
  const modoFundo = modoInicial(
    aparencia.animacaoFundo,
    windowsReduzAnimacoes || aparencia.reduzirAnimacoes
  )
  return (
    <CorpoDeConfiguracoes>
      {erro && <MensagemErro erro={erro} />}
      <GrupoConfig>
        <LinhaConfig
          testid="opcao-tema"
          ancora="Tema"
          rotulo={t('tema.titulo')}
          explicacao={t('configuracoes.temaExplicacao')}
          largo
        >
          <EscolhaDeTema />
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-tamanho"
          rotulo={t('tema.tamanho')}
          explicacao={t('tema.tamanhoDica')}
        >
          <Segmentado<TamanhoInterface>
            rotulo={t('tema.tamanho')}
            opcoes={TAMANHOS_INTERFACE.map((v) => ({
              valor: v,
              nome: t('tema.porcento', { v: Math.round(v * 100) })
            }))}
            valor={aparencia.tamanhoInterface}
            aoMudar={(v) => salvar({ tamanhoInterface: v })}
          />
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-fundo"
          ancora="Fundo"
          rotulo={t('configuracoes.fundo')}
          explicacao={
            atual.tipo === 'bioma'
              ? t('configuracoes.fundoAtual', { v: NOMES_BIOMAS[atual.bioma] })
              : t('configuracoes.fundoAtual', { v: t('configuracoes.fundoImagemSua') })
          }
        >
          <Botao aria-expanded={fundoAberto} onClick={() => setFundoAberto((a) => !a)}>
            {fundoAberto ? t('configuracoes.esconderFundos') : t('configuracoes.escolherFundo')}
          </Botao>
        </LinhaConfig>
        {fundoAberto && (
          <div className="pb-6">
            <EscolhaDoFundo aoMudar={avisar} />
          </div>
        )}
        <LinhaConfig
          testid="opcao-animacao-fundo"
          ancora="Animações"
          rotulo={t('telaAparencia.animacaoDoFundo')}
          explicacao={t('telaAparencia.oFundoParaSozinhoCom')}
          largo
        >
          <div role="radiogroup" aria-label={t('telaAparencia.animacaoDoFundo')}>
            {MODOS_ANIMACAO.map((m) => (
              <OpcaoRadio
                key={m}
                nome="animacao-fundo"
                marcada={modoFundo === m}
                aoEscolher={() => salvar({ animacaoFundo: m })}
              >
                {NOMES_ANIMACAO[m]}
              </OpcaoRadio>
            ))}
          </div>
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-reduzir-animacoes"
          rotulo={t('telaAparencia.reduzirAnimacoes')}
          explicacao={
            windowsReduzAnimacoes
              ? t('telaAparencia.ligadoPeloWindowsConfiguracoesAcessibili')
              : t('telaAparencia.tiraOsMovimentosDaTela')
          }
        >
          <Interruptor
            rotulo={t('telaAparencia.reduzirAnimacoes')}
            ligado={windowsReduzAnimacoes || aparencia.reduzirAnimacoes}
            disabled={windowsReduzAnimacoes}
            aoMudar={(v) => salvar({ reduzirAnimacoes: v })}
          />
        </LinhaConfig>
        <LinhaConfig
          testid="opcao-logo"
          rotulo={t('telaAparencia.mostrarLogoNaBarra')}
          explicacao={t('telaAparencia.mostrarLogoDica')}
        >
          <Interruptor
            rotulo={t('telaAparencia.mostrarLogoNaBarra')}
            ligado={aparencia.logoNaBarra}
            aoMudar={(v) => salvar({ logoNaBarra: v })}
          />
        </LinhaConfig>
        <LinhaIdioma />
      </GrupoConfig>
    </CorpoDeConfiguracoes>
  )
}

const OPCOES_TEMA: { tema: TemaApp; nome: string; dica: string }[] = [
  { tema: 'minecraft', nome: t('tema.minecraft'), dica: t('tema.minecraftDica') },
  { tema: 'escuro', nome: t('tema.escuro'), dica: t('tema.escuroDica') },
  { tema: 'claro', nome: t('tema.claro'), dica: t('tema.claroDica') },
  { tema: 'sistema', nome: t('tema.sistema'), dica: t('tema.sistemaDica') }
]

// As quatro opções de tema, cada uma com a miniatura desenhada com as cores do próprio tema.
// A troca é na hora e fica salva. Setas do teclado andam entre as opções (grupo de rádio).
// sugerido: o tema que ganha o selo "sugerido" (a primeira abertura destaca o Minecraft).
// compacta: as quatro numa linha, sem a frase de cada uma (primeira abertura).
export function EscolhaDeTema({
  sugerido,
  compacta = false
}: { sugerido?: TemaApp; compacta?: boolean } = {}): React.JSX.Element {
  const { aparencia, mudar } = useAparencia()
  const avisar = useAvisarSalvo()
  const grupo = useRef<HTMLDivElement>(null)
  if (!aparencia) return <></>
  const atual = aparencia.temaApp
  const escolher = (tema: TemaApp): void => {
    mudar({ temaApp: tema })
    avisar()
  }
  function teclas(e: React.KeyboardEvent): void {
    const passo =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0
    if (!passo) return
    e.preventDefault()
    const i = OPCOES_TEMA.findIndex((o) => o.tema === atual)
    const n = (i + passo + OPCOES_TEMA.length) % OPCOES_TEMA.length
    escolher(OPCOES_TEMA[n].tema)
    grupo.current?.querySelectorAll<HTMLButtonElement>('[role=radio]')[n]?.focus()
  }
  return (
    <div
      ref={grupo}
      role="radiogroup"
      aria-label={t('tema.titulo')}
      onKeyDown={teclas}
      className={`grid gap-3 ${compacta ? 'grid-cols-4' : 'grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]'}`}
    >
      {OPCOES_TEMA.map((o) => {
        const ativa = o.tema === atual
        return (
          <button
            key={o.tema}
            type="button"
            role="radio"
            aria-checked={ativa}
            tabIndex={ativa ? 0 : -1}
            data-tema-opcao={o.tema}
            onClick={() => escolher(o.tema)}
            className={`flex flex-col gap-2 rounded-(--raio-item) border-2 p-2 text-left transition-colors duration-(--dur-fast) apertar:scale-[0.98] ${
              ativa ? 'border-destaque' : 'border-borda passar:border-borda-campo'
            }`}
          >
            {o.tema === 'sistema' ? (
              <span className="grid aspect-[16/10] w-full grid-cols-2 overflow-hidden rounded-(--raio-pequeno)">
                <Miniatura tema="escuro" />
                <Miniatura tema="claro" />
              </span>
            ) : (
              <span className="block aspect-[16/10] w-full overflow-hidden rounded-(--raio-pequeno)">
                <Miniatura tema={o.tema} />
              </span>
            )}
            <span className="flex items-center gap-2 px-1 text-corpo font-semibold">
              {o.nome}
              {o.tema === sugerido && <Selo tom="destaque">{t('boasVindas.sugerido')}</Selo>}
            </span>
            {!compacta && <span className="px-1 pb-1 text-secundario text-muted">{o.dica}</span>}
          </button>
        )
      })}
    </div>
  )
}

// Uma janela do app em miniatura, nas cores do tema (os tokens valem dentro do data-tema).
function Miniatura({ tema }: { tema: TemaEfetivo }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-tema={tema}
      className={`flex h-full w-full gap-1 p-1 ${tema === 'minecraft' ? 'banner-padrao' : 'bg-fundo'}`}
    >
      <span className="flex w-1/4 flex-col gap-1 rounded-[0.2rem] bg-barra p-1">
        <span className="h-1 w-3/4 rounded-full bg-destaque" />
        <span className="h-1 w-full rounded-full bg-texto-suave opacity-60" />
        <span className="h-1 w-full rounded-full bg-texto-suave opacity-60" />
      </span>
      <span className="flex flex-1 flex-col gap-1 rounded-[0.2rem] bg-[var(--painel-conteudo)] p-1">
        <span className="h-1.5 w-1/2 rounded-full bg-texto" />
        <span className="flex flex-1 flex-col justify-end gap-1 rounded-[0.2rem] border border-borda bg-superficie p-1">
          <span className="h-1 w-2/3 rounded-full bg-texto-suave" />
          <span className="h-2 w-1/3 rounded-[0.15rem] bg-destaque" />
        </span>
      </span>
    </span>
  )
}

const NOMES_ANIMACAO: Record<ModoAnimacao, string> = {
  completa: t('telaAparencia.completa'),
  leve: t('telaAparencia.leveMetadeDasParticulasMais'),
  desligada: t('telaAparencia.desligadaFundoParado')
}

// O fundo do app inteiro (Fase V4, DESIGN.md seção 7.2), aberto embaixo da linha "Fundo do tema
// Minecraft". Biomas claros e escuros ou uma imagem minha, com ajustes, prévia ao vivo e "Desfazer"
// por 10 segundos depois de trocar.
function EscolhaDoFundo({ aoMudar }: { aoMudar: () => void }): React.JSX.Element {
  const { aparencia, fundoApp, screenshots, mudar, usarScreenshot, tema } = useAparencia()
  const imgs = useImagensFundo()
  const [desfazer, setDesfazer] = useState<{ escolha: EscolhaFundo; bioma: Bioma } | null>(null)
  const relogio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [apagar, setApagar] = useState<ImagemFundo | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  useEffect(() => () => clearTimeout(relogio.current), [])
  if (!aparencia) return <></>
  const atual: EscolhaFundo = aparencia.fundoApp ?? { tipo: 'bioma', bioma: aparencia.bioma }

  // Trocar de fundo (não os ajustes) guarda o anterior para o "Desfazer" por 10 segundos.
  function trocar(nova: EscolhaFundo, guardarAnterior = true): void {
    if (!aparencia) return
    if (guardarAnterior && !mesmaEscolha(nova, atual)) {
      setDesfazer({ escolha: atual, bioma: aparencia.bioma })
      clearTimeout(relogio.current)
      relogio.current = setTimeout(() => setDesfazer(null), 10_000)
    }
    mudar({ fundoApp: nova, ...(nova.tipo === 'bioma' ? { bioma: nova.bioma } : {}) })
    aoMudar()
  }

  async function confirmarApagar(): Promise<void> {
    if (!apagar) return
    const r = await window.api.apagarImagemFundo(apagar.nome)
    if (!r.ok) return setErro(r.erro)
    setErro(null)
    if (atual.tipo === 'imagem' && atual.imagem === apagar.nome) {
      mudar({ fundoApp: { tipo: 'bioma', bioma: aparencia!.bioma } })
    }
    setApagar(null)
    await imgs.recarregar()
  }

  const imagemAtual = atual.tipo === 'imagem' ? atual : null
  return (
    <div
      data-testid="escolha-do-fundo"
      className="flex flex-col divide-y divide-linha border-l-2 border-borda pl-5"
    >
      {tema !== 'minecraft' && (
        <Aviso tipo="atencao">
          <span className="flex-1">{t('tema.fundoSoMinecraft')}</span>
        </Aviso>
      )}
      <LinhaConfig largo rotulo={t('telaAparencia.previa')}>
        <div className="relative aspect-video w-full max-w-[32rem] overflow-hidden rounded-(--raio-item) border border-linha">
          <CamadaFundo escolha={fundoApp ?? atual} />
          <div className="placa-vidro absolute right-4 bottom-4 left-4 border border-borda px-4 py-3 text-meta">
            <b>{t('telaAparencia.assimFicaOVidro')}</b>
            <p className="text-muted">{t('telaAparencia.oTextoContinuaFacilDe')}</p>
          </div>
        </div>
        {desfazer && (
          <Aviso tipo="sucesso">
            <span className="flex-1">{t('telaAparencia.fundoDoAppTrocado')}</span>
            <Botao
              tamanho="pequeno"
              onClick={() => {
                mudar({ fundoApp: desfazer.escolha, bioma: desfazer.bioma })
                setDesfazer(null)
              }}
            >
              {t('telaAparencia.desfazer')}
            </Botao>
          </Aviso>
        )}
      </LinhaConfig>

      <LinhaConfig largo rotulo={t('telaAparencia.bioma')}>
        <GradeBiomas
          atual={atual.tipo === 'bioma' ? atual.bioma : null}
          aoEscolher={(b) => trocar({ tipo: 'bioma', bioma: b })}
        />
      </LinhaConfig>

      <LinhaConfig largo rotulo={t('telaAparencia.minhaImagem')}>
        <GradeImagens
          imagens={imgs.imagens}
          atual={imagemAtual?.imagem ?? null}
          aoEscolher={(nome) => trocar(escolhaDeImagem(nome, atual))}
          aoEscolherOutra={async () => {
            const nome = await imgs.escolher()
            if (nome) trocar(escolhaDeImagem(nome, atual))
          }}
        />
        {imgs.erro && <MensagemErro erro={imgs.erro} />}
        {imagemAtual && (
          <AjustesImagem
            url={urlDoFundo(imagemAtual.imagem)}
            ajuste={imagemAtual.ajuste}
            aoMudar={(ajuste) => trocar({ ...imagemAtual, ajuste }, false)}
          />
        )}
      </LinhaConfig>

      <LinhaConfig largo rotulo={t('telaAparencia.seusPrintsDoJogo')}>
        {screenshots.length === 0 ? (
          <p className="text-meta text-muted">{t('telaAparencia.nenhumPrintEncontradoNoJogo')}</p>
        ) : (
          <>
            <p className="text-meta text-muted">{t('telaAparencia.cliqueNumPrintParaUsar')}</p>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
              {screenshots.map((s) => (
                <li key={s.nome} className="anim-item">
                  <button
                    type="button"
                    onClick={async () => {
                      const nome = await usarScreenshot(s.nome)
                      if (!nome) return
                      await imgs.recarregar()
                      trocar(escolhaDeImagem(nome, atual))
                    }}
                    title={t('telaAparencia.usarComoFundo', { nome: s.nome })}
                    className="block w-full overflow-hidden rounded-(--raio-pequeno) border border-linha transition-colors duration-(--dur-fast) hover:border-muted"
                  >
                    <img
                      src={s.miniatura}
                      alt={t('telaAparencia.print', { nome: s.nome })}
                      className="aspect-video w-full object-cover"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </LinhaConfig>

      <LinhaConfig largo testid="opcao-apagar-imagem" rotulo={t('telaAparencia.minhasImagens')}>
        {erro && <MensagemErro erro={erro} />}
        {imgs.imagens === null ? (
          <Esqueleto linhas={2} />
        ) : imgs.imagens.length === 0 ? (
          <p className="text-meta text-muted">{t('telaAparencia.nenhumaImagemGuardadaAindaAs')}</p>
        ) : (
          <ul className="flex max-w-[48rem] flex-col gap-2">
            {imgs.imagens.map((img, n) => (
              <li
                key={img.nome}
                className="flex items-center gap-3 rounded-(--raio-pequeno) border border-linha bg-panel-2 p-2"
              >
                <img
                  src={img.url}
                  alt={t('telaAparencia.imagem', { v: n + 1 })}
                  className="aspect-video w-28 shrink-0 rounded-[calc(var(--raio-pequeno)-4px)] object-cover"
                />
                <span className="min-w-0 flex-1 text-meta">
                  <b>{t('telaAparencia.imagem', { v: n + 1 })}</b>
                  <span className="block text-muted">
                    {img.usadaEm.length
                      ? t('telaAparencia.emUso', { lista: img.usadaEm.join(', ') })
                      : t('telaAparencia.semUso')}
                  </span>
                </span>
                <Botao variante="perigo" tamanho="pequeno" onClick={() => setApagar(img)}>
                  {t('telaAparencia.apagar')}
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </LinhaConfig>

      <Dialogo
        aberto={apagar !== null}
        titulo={t('telaAparencia.apagarEstaImagem')}
        aoCancelar={() => setApagar(null)}
        acao={{
          rotulo: t('telaAparencia.apagar2'),
          variante: 'perigo',
          aoClicar: () => void confirmarApagar()
        }}
      >
        <p className="text-meta">
          {t('telaAparencia.aCopiaGuardadaPeloApp')}
          {apagar?.usadaEm.length
            ? t('telaAparencia.quemUsaEstaImagemVolta', {
                join: apagar.usadaEm.join(', '),
                v: apagar.usadaEm.includes(t('p.instalacoes.fundoDoApp'))
                  ? t('telaAparencia.oBioma')
                  : t('telaAparencia.igualAoApp')
              })
            : ''}
        </p>
      </Dialogo>
    </div>
  )
}
