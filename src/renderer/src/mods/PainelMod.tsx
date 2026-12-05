import { useCallback, useEffect, useState } from 'react'
import { useApi } from '../componentes/api'
import {
  CORES_ETIQUETA,
  type CampoConfig,
  type ConfigLida,
  type CorEtiqueta,
  type CorrecaoMod,
  type ErroTela,
  type ItemInstalado,
  type Progresso,
  type VersoesDoMod
} from '../../../shared/tipos'
import { Editor } from '../arquivos/TelaArquivos'
import { MensagemErro } from '../componentes/MensagemErro'
import { campo as classeCampo } from '../componentes/estilos'
import { dataHora, tamanho } from '../componentes/formato'
import { BarraProgresso, Esqueleto } from '../componentes/movimento'
import { CardPainel } from '../componentes/paineis'
import {
  Aviso,
  Botao,
  Campo,
  Dialogo,
  EstadoVazio,
  Interruptor,
  LinhaControle,
  Selecao
} from '../componentes/ui'
import { IconeAtencao, IconeMods } from '../icones'
import { COR_ETIQUETA } from './etiquetas'
import { DadosDoItem, PainelDeConteudo, type AbaDoPainel } from './PainelDeConteudo'
import { t } from '../../../shared/i18n'

// Painel de um mod ou plugin instalado (Fase 25; Passo 56 na moldura comum): Visão geral, Versões
// e Configuração. No rodapé, fixos: Atualizar (quando tem versão nova), o interruptor de ativo,
// Página completa e Remover.
export function PainelMod({
  item,
  ligado,
  ocupado,
  aoFechar,
  aoMudar,
  aoCorrigir,
  aoRemover,
  aoAlternar,
  aoAtualizar,
  aoAbrirPagina
}: {
  item: ItemInstalado
  ligado: boolean
  ocupado: boolean
  aoFechar: () => void
  aoMudar: () => Promise<void>
  aoCorrigir: (c: CorrecaoMod) => void
  aoRemover: () => void
  aoAlternar: (ativo: boolean) => void
  aoAtualizar: (() => void) | null
  aoAbrirPagina: (() => void) | null
}): React.JSX.Element {
  const [aba, setAba] = useState<AbaDoPainel>('geral')
  // A aba Versões e o rodapé mexem no mesmo arquivo: enquanto um roda, o outro espera.
  const [trocando, setTrocando] = useState(false)
  const parado = ocupado || trocando

  const arquivo = item.chave.slice('extras:'.length)

  return (
    <PainelDeConteudo
      rotulo={t('painelMod.mod', { titulo: item.titulo })}
      icone={item.icone}
      titulo={item.titulo}
      linha={`${item.versao ?? t('painelMod.semVersao')} · ${item.caminho ?? arquivo}`}
      aba={aba}
      aoMudarAba={setAba}
      aoFechar={aoFechar}
      rodape={
        <>
          {item.pendente !== 'instalar' && (
            <span className="mr-auto flex items-center gap-2 text-corpo">
              <Interruptor
                ligado={item.ativo}
                rotulo={`${item.titulo}: ${item.ativo ? t('painelMod.ativo') : t('painelMod.desativado')}`}
                disabled={parado || item.removerAoDesligar}
                aoMudar={aoAlternar}
              />
              {item.ativo ? t('painelMod.ativo2') : t('painelMod.desativado2')}
            </span>
          )}
          {aoAbrirPagina && <Botao onClick={aoAbrirPagina}>{t('painelMod.paginaCompleta')}</Botao>}
          {item.removivel && (
            <Botao
              variante="perigo"
              disabled={parado || item.removerAoDesligar}
              onClick={aoRemover}
            >
              {item.removerAoDesligar
                ? t('painelMod.seraRemovidoAoDesligar')
                : t('painelMod.remover')}
            </Botao>
          )}
          {aoAtualizar && (
            <Botao variante="primario" disabled={parado} onClick={aoAtualizar}>
              {t('painelMod.atualizar')}
            </Botao>
          )}
        </>
      }
    >
      {aba === 'geral' && (
        <VisaoGeral item={item} ocupado={ocupado} aoMudar={aoMudar} aoCorrigir={aoCorrigir} />
      )}
      {aba === 'config' && <Configuracao arquivo={arquivo} ligado={ligado} />}
      {aba === 'versoes' && (
        <Versoes
          item={item}
          arquivo={arquivo}
          aoMudar={aoMudar}
          parado={parado}
          aoRodar={setTrocando}
        />
      )}
    </PainelDeConteudo>
  )
}

// ---------- Visão geral ----------

function VisaoGeral({
  item,
  ocupado,
  aoMudar,
  aoCorrigir
}: {
  item: ItemInstalado
  ocupado: boolean
  aoMudar: () => Promise<void>
  aoCorrigir: (c: CorrecaoMod) => void
}): React.JSX.Element {
  const api = useApi()
  const [cor, setCor] = useState<CorEtiqueta | null>(item.cor)
  const [nota, setNota] = useState(item.nota)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const mudou = cor !== item.cor || nota !== item.nota

  async function salvar(): Promise<void> {
    setSalvando(true)
    setErro(null)
    const r = await api.mudarEtiquetaMod(item.idMod, cor, nota)
    setSalvando(false)
    if (!r.ok) return setErro(r.erro)
    await aoMudar()
  }

  const veioDe = [
    item.fonte === 'manual' ? t('painelMod.instaladoManualmente') : NOMES_FONTE[item.fonte],
    item.doModpack && t('painelMod.doModpack'),
    item.doServidor && t('painelMod.doServidor')
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      {/* No topo, o que precisa de ação: a versão nova (Atualizar fica no rodapé) e os problemas. */}
      {item.atualizacao && !item.travado && (
        <Aviso tipo="atencao">{t('painelMod.temVersaoNova')}</Aviso>
      )}
      {item.problemas.length > 0 && (
        <CardPainel titulo={t('painelMod.problemas', { length: item.problemas.length })}>
          <ul className="flex flex-col gap-3">
            {item.problemas.map((p, i) => (
              <li key={i} className="flex flex-col gap-2 border-l-4 border-warning pl-3 text-meta">
                <span>
                  <IconeAtencao className="mr-1 inline h-[1em] w-[1em] align-[-0.125em]" />
                  {p.texto}
                </span>
                {p.correcao && (
                  <Botao
                    tamanho="pequeno"
                    variante="secundario"
                    className="self-start"
                    disabled={ocupado}
                    onClick={() => aoCorrigir(p.correcao!)}
                  >
                    {p.correcao.rotulo}
                  </Botao>
                )}
              </li>
            ))}
          </ul>
        </CardPainel>
      )}

      <DadosDoItem
        itens={[
          [t('painelMod.veioDe'), veioDe],
          [
            t('painelMod.versao'),
            `${item.versao ?? '—'}${item.travado ? ` (${t('painelMod.travada')})` : ''}`
          ],
          [t('painelMod.tamanho'), item.tamanho !== null ? tamanho(item.tamanho) : '—'],
          [t('painelMod.instaladoEm'), item.data ? dataHora(item.data) : '—'],
          [t('painelMod.ativo2'), item.ativo ? t('painelMod.sim') : t('painelMod.nao')],
          ...(item.categorias.length
            ? [[t('painelMod.categorias'), item.categorias.join(', ')] as [string, string]]
            : [])
        ]}
      />

      <CardPainel titulo={t('painelMod.etiquetaENota')}>
        <div
          className="flex flex-wrap items-center gap-2"
          role="radiogroup"
          aria-label={t('painelMod.corDaEtiqueta')}
        >
          <button
            type="button"
            role="radio"
            aria-checked={!cor}
            onClick={() => setCor(null)}
            className={`h-7 border-2 px-2 text-xs ${!cor ? 'border-accent' : 'border-linha'}`}
          >
            {t('painelMod.semCor')}
          </button>
          {CORES_ETIQUETA.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={cor === c}
              aria-label={COR_ETIQUETA[c].nome}
              title={COR_ETIQUETA[c].nome}
              onClick={() => setCor(c)}
              style={{ background: COR_ETIQUETA[c].hex }}
              className={`h-7 w-7 border-2 ${cor === c ? 'border-texto' : 'border-transparent'}`}
            />
          ))}
        </div>
        <textarea
          aria-label={t('painelMod.notaSobreOMod')}
          placeholder={t('painelMod.umaNotaParaVoceEx')}
          maxLength={500}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          className={`${classeCampo} mt-3 h-20 resize-none py-2`}
        />
        <div className="mt-2 flex justify-end">
          <Botao
            tamanho="pequeno"
            variante="primario"
            disabled={!mudou || salvando}
            onClick={salvar}
          >
            {salvando ? t('painelMod.salvando') : t('painelMod.salvarEtiqueta')}
          </Botao>
        </div>
        {erro && <MensagemErro erro={erro} />}
      </CardPainel>
    </>
  )
}

const NOMES_FONTE: Record<Exclude<ItemInstalado['fonte'], 'manual'>, string> = {
  modrinth: 'Modrinth',
  curseforge: 'CurseForge',
  hangar: 'Hangar'
}

// ---------- Configuração ----------

// Também usada pelo painel de um projeto já instalado (DetalhesProjeto).
export function Configuracao({
  arquivo,
  ligado
}: {
  arquivo: string
  ligado: boolean
}): React.JSX.Element {
  const api = useApi()
  const [arquivos, setArquivos] = useState<string[] | null>(null)
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [config, setConfig] = useState<ConfigLida | null>(null)
  const [mudancas, setMudancas] = useState<Record<string, CampoConfig['valor']>>({})
  const [texto, setTexto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [restaurando, setRestaurando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)

  useEffect(() => {
    api.configsDoMod(arquivo).then((r) => {
      if (!r.ok) return setErro(r.erro)
      setArquivos(r.valor)
      setEscolhido(r.valor[0] ?? null)
    })
  }, [api, arquivo])

  const abrir = useCallback(
    async (caminho: string): Promise<void> => {
      setConfig(null)
      setMudancas({})
      setErro(null)
      const r = await api.lerConfigMod(caminho)
      if (r.ok) setConfig(r.valor)
      else setErro(r.erro)
    },
    [api]
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- abre o arquivo escolhido
    if (escolhido && !texto) void abrir(escolhido)
  }, [escolhido, texto, abrir])

  async function salvar(): Promise<void> {
    if (!config) return
    setSalvando(true)
    setErro(null)
    setAviso(null)
    const r = await api.salvarConfigMod(config.caminho, config.hash, mudancas)
    setSalvando(false)
    if (!r.ok) return setErro(r.erro)
    setAviso(
      r.valor ? t('painelMod.salvoReinicieOServidorPara') : t('painelMod.salvoValeNaProximaVez')
    )
    await abrir(config.caminho)
  }

  async function restaurar(): Promise<void> {
    if (!escolhido) return
    const r = await api.restaurarConfigMod(escolhido)
    setRestaurando(false)
    if (!r.ok) return setErro(r.erro)
    setAviso(
      t('painelMod.arquivoApagadoACopiaFicou', {
        v: r.valor ? t('painelMod.quandoOServidorReiniciar') : t('painelMod.naProximaVezQueO')
      })
    )
    const lista = (arquivos ?? []).filter((a) => a !== escolhido)
    setArquivos(lista)
    setEscolhido(lista[0] ?? null)
    setConfig(null)
  }

  if (!arquivos) return erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={4} />
  if (!arquivos.length) {
    return (
      <EstadoVazio
        icone={<IconeMods />}
        titulo={t('painelMod.nenhumArquivoDeConfiguracao')}
        texto={t('painelMod.naoAcheiArquivosDesteMod')}
      />
    )
  }

  const editaveis = config?.campos.filter((c) => c.tipo !== 'leitura').length ?? 0
  const secoes = config ? [...new Set(config.campos.map((c) => c.secao ?? ''))] : []
  const alterado = Object.keys(mudancas).length > 0

  return (
    <div className="flex flex-col gap-4">
      {ligado && <Aviso tipo="atencao">{t('painelMod.oServidorEstaLigadoO')}</Aviso>}
      {aviso && <Aviso tipo="sucesso">{aviso}</Aviso>}
      {erro && <MensagemErro erro={erro} />}

      <div className="flex flex-wrap items-center gap-2">
        <Selecao
          aria-label={t('painelMod.arquivoDeConfiguracao')}
          value={escolhido ?? ''}
          onChange={(e) => {
            setEscolhido(e.target.value)
            setTexto(false)
            setAviso(null)
          }}
          className="min-w-0 flex-1"
        >
          {arquivos.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Selecao>
        <Botao tamanho="pequeno" onClick={() => setTexto(!texto)}>
          {texto ? t('painelMod.verComoFormulario') : t('painelMod.editarComoTexto')}
        </Botao>
        <Botao tamanho="pequeno" variante="perigo" onClick={() => setRestaurando(true)}>
          {t('painelMod.restaurarPadrao')}
        </Botao>
      </div>

      {texto && escolhido ? (
        <Editor
          caminho={escolhido}
          aoFechar={() => setTexto(false)}
          aoSalvar={(reiniciar) => {
            setAviso(reiniciar ? t('painelMod.salvoReinicieOServidorPara2') : t('painelMod.salvo'))
            setTexto(false)
          }}
        />
      ) : !config ? (
        !erro && <Esqueleto linhas={6} />
      ) : !config.campos.length ? (
        <p className="text-meta text-muted">{t('painelMod.naoConseguiMontarUmFormulario')}</p>
      ) : (
        <>
          {editaveis < config.campos.length && (
            <p className="text-xs text-muted">{t('painelMod.algumasOpcoesSoDaPara')}</p>
          )}
          {secoes.map((s) => (
            <section key={s} className="flex flex-col gap-3">
              {s && <h3 className="text-meta font-semibold text-texto-suave">{s}</h3>}
              {config.campos
                .filter((c) => (c.secao ?? '') === s)
                .map((c) => (
                  <CampoDoForm
                    key={c.id}
                    campo={c}
                    valor={c.id in mudancas ? mudancas[c.id] : c.valor}
                    aoMudar={(v) =>
                      setMudancas((m) => {
                        const novo = { ...m }
                        if (JSON.stringify(v) === JSON.stringify(c.valor)) delete novo[c.id]
                        else novo[c.id] = v
                        return novo
                      })
                    }
                  />
                ))}
            </section>
          ))}
          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-linha bg-flutuante py-3">
            <Botao disabled={!alterado || salvando} onClick={() => setMudancas({})}>
              {t('painelMod.desfazer')}
            </Botao>
            <Botao variante="primario" disabled={!alterado || salvando} onClick={salvar}>
              {salvando ? t('painelMod.salvando') : t('painelMod.salvar')}
            </Botao>
          </div>
        </>
      )}

      <Dialogo
        aberto={restaurando}
        titulo={t('painelMod.restaurarOPadraoDesteArquivo')}
        aoCancelar={() => setRestaurando(false)}
        acao={{ rotulo: t('painelMod.restaurarPadrao'), variante: 'perigo', aoClicar: restaurar }}
      >
        <p>
          {t('painelMod.antesUmaCopiaDe')} <b>{escolhido}</b> {t('painelMod.vaiParaOsBackupsDo')}
          {ligado && t('painelMod.comOServidorLigadoIsso')}
        </p>
      </Dialogo>
    </div>
  )
}

function CampoDoForm({
  campo: c,
  valor,
  aoMudar
}: {
  campo: CampoConfig
  valor: CampoConfig['valor']
  aoMudar: (v: CampoConfig['valor']) => void
}): React.JSX.Element {
  const descricao = c.descricao && (
    <p className="text-xs whitespace-pre-line text-muted">{c.descricao}</p>
  )
  if (c.tipo === 'bool') {
    return (
      <LinhaControle rotulo={c.nome} ligado={valor === true} aoMudar={(v) => aoMudar(v)}>
        {c.descricao && <span className="whitespace-pre-line">{c.descricao}</span>}
      </LinhaControle>
    )
  }
  return (
    <label className="flex flex-col gap-1 text-meta">
      <span className={`font-bold ${c.tipo === 'leitura' ? 'text-muted' : ''}`}>{c.nome}</span>
      {descricao}
      {c.tipo === 'lista' ? (
        <textarea
          value={(valor as string[]).join('\n')}
          onChange={(e) => aoMudar(e.target.value.split('\n').filter((x) => x.trim() !== ''))}
          className={`${classeCampo} h-24 resize-y py-2 font-mono`}
          aria-describedby={undefined}
          placeholder={t('painelMod.umItemPorLinha')}
        />
      ) : c.tipo === 'leitura' ? (
        <span className="font-mono text-xs break-all text-muted">
          {String(valor).slice(0, 120) || t('painelMod.valorDeVariasLinhas')}
        </span>
      ) : (
        <Campo
          value={String(valor)}
          inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
          onChange={(e) => aoMudar(e.target.value)}
          className="font-mono"
        />
      )}
    </label>
  )
}

// ---------- Versões ----------

function Versoes({
  item,
  arquivo,
  aoMudar,
  parado,
  aoRodar
}: {
  item: ItemInstalado
  arquivo: string
  aoMudar: () => Promise<void>
  parado: boolean
  aoRodar: (rodando: boolean) => void
}): React.JSX.Element {
  const api = useApi()
  const [dados, setDados] = useState<VersoesDoMod | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => api.aoProgredir(setProgresso), [api])

  const carregar = useCallback(async (): Promise<void> => {
    const r = await api.versoesDoMod(arquivo)
    if (r.ok) setDados(r.valor)
    else setErro(r.erro)
  }, [api, arquivo])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura
    void carregar()
  }, [carregar])

  async function rodar(
    nome: string,
    acao: () => Promise<{ ok: boolean; erro?: ErroTela }>,
    depois: string
  ): Promise<void> {
    setOcupado(nome)
    setErro(null)
    setAviso(null)
    aoRodar(true)
    const r = await acao().finally(() => aoRodar(false))
    setOcupado(null)
    setProgresso(null)
    if (!r.ok && r.erro) return setErro(r.erro)
    setAviso(depois)
    await aoMudar()
  }

  if (!dados) return erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={5} />

  const reiniciar = t('painelMod.comOServidorLigadoA')
  return (
    <div className="flex flex-col gap-4">
      {aviso && <Aviso tipo="sucesso">{aviso}</Aviso>}
      {erro && <MensagemErro erro={erro} />}
      <LinhaControle
        rotulo={t('painelMod.travarVersao')}
        ligado={dados.travado}
        aoMudar={async (v) => {
          const r = await api.travarVersaoMod(dados.idMod, v)
          if (!r.ok) return setErro(r.erro)
          await Promise.all([carregar(), aoMudar()])
        }}
      >
        {t('painelMod.travadaElaNaoApareceEm')}
      </LinhaControle>
      {dados.anterior && (
        <div className="flex flex-wrap items-center gap-3 border-l-4 border-accent bg-panel-2 px-3 py-2 text-meta">
          <span className="flex-1">
            {t('painelMod.versaoAnteriorGuardada')} <b>{dados.anterior}</b>
          </span>
          <Botao
            tamanho="pequeno"
            disabled={parado}
            onClick={() =>
              rodar(
                'voltar',
                () => api.voltarVersaoMod(arquivo),
                t('painelMod.prontoVoltouParaAVersao', { anterior: dados.anterior, reiniciar })
              )
            }
          >
            {ocupado === 'voltar'
              ? t('painelMod.voltando')
              : t('painelMod.voltarParaAVersaoAnterior')}
          </Botao>
        </div>
      )}
      {ocupado && progresso && (
        <BarraProgresso
          rotulo={progresso.etapa}
          valor={progresso.recebido}
          maximo={progresso.total}
        />
      )}
      {!dados.versoes.length ? (
        <p className="text-meta text-muted">
          {item.fonte === 'manual'
            ? t('painelMod.esteModFoiInstaladoA')
            : t('painelMod.naoAcheiVersoesDesteMod')}
        </p>
      ) : (
        <CardPainel titulo={t('painelMod.versoesCompativeis', { length: dados.versoes.length })}>
          <ul className="flex flex-col divide-y divide-linha">
            {dados.versoes.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-2 text-meta">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold" title={v.nome}>
                    {v.nome}
                  </p>
                  <p className="text-xs text-muted">
                    {dataHora(v.data)} ·{' '}
                    {v.tipo === 'release'
                      ? t('painelMod.estavel')
                      : v.tipo === 'beta'
                        ? t('painelMod.beta')
                        : t('painelMod.alfa')}
                  </p>
                </div>
                {v.atual ? (
                  <span className="bg-accent px-1.5 py-0.5 text-xs text-accent-text">
                    {t('painelMod.instalada')}
                  </span>
                ) : (
                  <Botao
                    tamanho="pequeno"
                    disabled={parado}
                    onClick={() =>
                      rodar(
                        v.id,
                        () => api.trocarVersaoMod(arquivo, v.id),
                        t('painelMod.trocadoParaAVersaoDe', { nome: v.nome, reiniciar })
                      )
                    }
                  >
                    {ocupado === v.id ? t('painelMod.trocando') : t('painelMod.usarEstaVersao')}
                  </Botao>
                )}
              </li>
            ))}
          </ul>
        </CardPainel>
      )}
    </div>
  )
}
