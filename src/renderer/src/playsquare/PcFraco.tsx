import { useCallback, useEffect, useState } from 'react'
import type { ErroTela, EstadoPcFraco, ResultadoPcFraco } from '../../../shared/tipos'
import { t, type Chave } from '../../../shared/i18n'
import { GrupoConfig, LinhaConfig } from '../componentes/ListaConfiguracoes'
import { MensagemErro } from '../componentes/MensagemErro'
import { Esqueleto } from '../componentes/movimento'
import { Aviso, Botao, Dialogo, Interruptor } from '../componentes/ui'

// Passo 72 (B3 a B5): grupo PC fraco da aba Configurações da instalação. Só muda o options.txt
// da pasta da instalação; o Sodium entra pelo mesmo caminho da tela Conteúdo.

const NOMES: Record<string, Chave> = {
  graphicsPreset: 'pcFraco.opcao.graphicsPreset',
  graphicsMode: 'pcFraco.opcao.graphicsMode',
  renderDistance: 'pcFraco.opcao.renderDistance',
  simulationDistance: 'pcFraco.opcao.simulationDistance',
  biomeBlendRadius: 'pcFraco.opcao.biomeBlendRadius',
  prioritizeChunkUpdates: 'pcFraco.opcao.prioritizeChunkUpdates',
  ao: 'pcFraco.opcao.ao',
  renderClouds: 'pcFraco.opcao.renderClouds',
  cloudRange: 'pcFraco.opcao.cloudRange',
  particles: 'pcFraco.opcao.particles',
  mipmapLevels: 'pcFraco.opcao.mipmapLevels',
  entityShadows: 'pcFraco.opcao.entityShadows',
  entityDistanceScaling: 'pcFraco.opcao.entityDistanceScaling',
  menuBackgroundBlurriness: 'pcFraco.opcao.menuBackgroundBlurriness',
  cutoutLeaves: 'pcFraco.opcao.cutoutLeaves',
  improvedFog: 'pcFraco.opcao.improvedFog',
  improvedTransparency: 'pcFraco.opcao.improvedTransparency',
  weatherRadius: 'pcFraco.opcao.weatherRadius',
  maxAnisotropyBit: 'pcFraco.opcao.maxAnisotropyBit',
  textureFiltering: 'pcFraco.opcao.textureFiltering'
}

const GRAFICOS: Record<string, Chave> = {
  '0': 'pcFraco.valor.rapido',
  '1': 'pcFraco.valor.bonito',
  '2': 'pcFraco.valor.fabuloso',
  fast: 'pcFraco.valor.rapido',
  fancy: 'pcFraco.valor.bonito',
  fabulous: 'pcFraco.valor.fabuloso',
  custom: 'pcFraco.valor.personalizado'
}

// Os valores que são uma escolha da lista do jogo, com o nome que a tela do jogo usa.
const VALORES: Record<string, Record<string, Chave>> = {
  graphicsPreset: GRAFICOS,
  graphicsMode: GRAFICOS,
  particles: {
    '0': 'pcFraco.valor.todas',
    '1': 'pcFraco.valor.menos',
    '2': 'pcFraco.valor.minimas'
  },
  renderClouds: {
    true: 'pcFraco.valor.bonito',
    fast: 'pcFraco.valor.rapido',
    false: 'pcFraco.valor.desligado'
  },
  textureFiltering: { '0': 'pcFraco.valor.nenhuma' },
  prioritizeChunkUpdates: { '0': 'pcFraco.valor.nenhuma' }
}

function legivel(chave: string, valor: string | null): string {
  if (valor === null) return t('pcFraco.padraoDoJogo')
  const v = valor.replace(/^"|"$/g, '')
  const nome = VALORES[chave]?.[v]
  if (nome) return t(nome)
  if (v === 'true') return t('pcFraco.valor.ligado')
  if (v === 'false') return t('pcFraco.valor.desligado')
  return v
}

export function PcFraco({ id }: { id: string }): React.JSX.Element {
  const [estado, setEstado] = useState<EstadoPcFraco | null>(null)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const [aberto, setAberto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [resultado, setResultado] = useState<ResultadoPcFraco | 'voltou' | null>(null)

  const carregar = useCallback(
    () =>
      window.api.estadoPcFraco(id).then((r) => {
        if (r.ok) setEstado(r.valor)
        else setErro(r.erro)
      }),
    [id]
  )

  useEffect(() => {
    let vivo = true
    const ler = (): void =>
      void window.api.estadoPcFraco(id).then((r) => {
        if (!vivo) return
        if (r.ok) setEstado(r.valor)
        else setErro(r.erro)
      })
    ler()
    // O jogo abriu ou fechou: o botão liga ou desliga na hora.
    const parar = window.api.aoMudarJogo((a) => {
      if (a.id === id) ler()
    })
    return () => {
      vivo = false
      parar()
    }
  }, [id])

  async function rodar(
    f: () => Promise<{ ok: true } | { ok: false; erro: ErroTela }>
  ): Promise<boolean> {
    setOcupado(true)
    setErro(null)
    const r = await f()
    setOcupado(false)
    if (!r.ok) setErro(r.erro)
    await carregar()
    return r.ok
  }

  async function aplicar(): Promise<void> {
    setResultado(null)
    setOcupado(true)
    setErro(null)
    const r = await window.api.aplicarPcFraco(id)
    setOcupado(false)
    setAberto(false)
    if (!r.ok) setErro(r.erro)
    else setResultado(r.valor)
    await carregar()
  }

  if (!estado) {
    return (
      <GrupoConfig titulo={t('pcFraco.titulo')}>
        {erro ? <MensagemErro erro={erro} /> : <Esqueleto linhas={2} />}
      </GrupoConfig>
    )
  }

  const travado = estado.jogoAberto
  const nadaAMudar = !estado.mudancas.length && estado.sodium.situacao !== 'instalar'

  return (
    <GrupoConfig titulo={t('pcFraco.titulo')} id="pc-fraco">
      <LinhaConfig
        testid="opcao-pc-fraco"
        rotulo={t('pcFraco.deixarMaisLeve')}
        explicacao={travado ? t('pcFraco.fecheOJogoParaMudar') : t('pcFraco.explicacao')}
      >
        {estado.aplicado && (
          <Botao
            data-testid="pc-fraco-voltar"
            disabled={travado || ocupado}
            onClick={async () => {
              setResultado(null)
              if (await rodar(() => window.api.voltarPcFraco(id))) setResultado('voltou')
            }}
          >
            {t('pcFraco.voltarComoEstava')}
          </Botao>
        )}
        <Botao
          data-testid="pc-fraco-abrir"
          disabled={travado || ocupado}
          onClick={() => {
            setResultado(null)
            setAberto(true)
          }}
        >
          {t('pcFraco.deixarMaisLeve')}
        </Botao>
      </LinhaConfig>
      {estado.openGL.disponivel && (
        <LinhaConfig
          testid="opcao-opengl"
          rotulo={t('pcFraco.usarOpenGL')}
          explicacao={t('pcFraco.usarOpenGLExplicacao')}
        >
          <Interruptor
            rotulo={t('pcFraco.usarOpenGL')}
            ligado={estado.openGL.ligado}
            disabled={travado || ocupado || estado.perguntarOpcoes}
            motivo={travado ? t('pcFraco.fecheOJogoParaMudar') : undefined}
            aoMudar={(ligar) => void rodar(() => window.api.usarOpenGL(id, ligar))}
          />
        </LinhaConfig>
      )}
      {(resultado || erro) && (
        <div className="flex flex-col gap-2 py-4" data-testid="pc-fraco-resultado">
          {resultado === 'voltou' && <Aviso tipo="sucesso">{t('pcFraco.voltou')}</Aviso>}
          {resultado && resultado !== 'voltou' && (
            <Aviso tipo={resultado.sodium === 'falhou' ? 'atencao' : 'sucesso'}>
              <span>
                {resultado.opcoes
                  ? t('pcFraco.mudaramN', { n: resultado.opcoes })
                  : t('pcFraco.nenhumaOpcaoMudou')}{' '}
                {resultado.sodium === 'instalado' && t('pcFraco.sodiumInstalado')}
                {resultado.sodium === 'falhou' &&
                  t('pcFraco.sodiumFalhou', { erro: resultado.erroSodium ?? '' })}
              </span>
            </Aviso>
          )}
          {erro && <MensagemErro erro={erro} />}
        </div>
      )}

      {estado.perguntarOpcoes ? (
        <Dialogo
          aberto={aberto}
          titulo={t('useJogar.copiarSuasConfiguracoesDoJogo')}
          aoCancelar={() => setAberto(false)}
          acao={{
            rotulo: t('pcFraco.copiar'),
            variante: 'primario',
            ocupado,
            aoClicar: () => void rodar(() => window.api.responderOpcoesPcFraco(id, true))
          }}
        >
          <p className="text-meta">{t('pcFraco.antesUmaPergunta')}</p>
          <Botao
            className="mt-3 self-start"
            disabled={ocupado}
            onClick={() => void rodar(() => window.api.responderOpcoesPcFraco(id, false))}
          >
            {t('useJogar.naoComecarDoPadrao')}
          </Botao>
        </Dialogo>
      ) : (
        <Dialogo
          aberto={aberto}
          titulo={t('pcFraco.deixarMaisLeve')}
          aoCancelar={() => setAberto(false)}
          acao={{
            rotulo: t('pcFraco.aplicar'),
            variante: 'primario',
            ocupado,
            desabilitado: nadaAMudar,
            aoClicar: () => void aplicar()
          }}
        >
          <div className="flex flex-col gap-4 text-meta" data-testid="pc-fraco-previa">
            <p data-testid="pc-fraco-sodium">
              {estado.sodium.situacao === 'instalar'
                ? t('pcFraco.tambemInstala', {
                    itens: estado.sodium.itens.map((x) => `${x.titulo} ${x.versao}`).join(', ')
                  })
                : estado.sodium.situacao === 'jaTem'
                  ? t('pcFraco.jaTemSodium', { titulo: estado.sodium.titulo })
                  : estado.sodium.motivo}
            </p>
            {estado.modpack && estado.sodium.situacao === 'instalar' && (
              <Aviso tipo="atencao">{t('pcFraco.porCimaDoModpack')}</Aviso>
            )}
            {estado.mudancas.length ? (
              <table className="w-full border-collapse text-left">
                <thead className="text-texto-suave">
                  <tr>
                    <th scope="col" className="pb-1 font-normal">
                      {t('pcFraco.opcao')}
                    </th>
                    <th scope="col" className="pb-1 font-normal">
                      {t('pcFraco.agora')}
                    </th>
                    <th scope="col" className="pb-1 font-normal">
                      {t('pcFraco.depois')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {estado.mudancas.map((m) => (
                    <tr key={m.chave} data-chave={m.chave}>
                      <td className="py-1.5 pr-4">
                        {NOMES[m.chave] ? t(NOMES[m.chave]) : m.chave}
                      </td>
                      <td className="py-1.5 pr-4 text-texto-suave whitespace-nowrap tabular-nums">
                        {legivel(m.chave, m.antes)}
                      </td>
                      <td className="py-1.5 font-semibold whitespace-nowrap tabular-nums">
                        {legivel(m.chave, m.depois)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>{t('pcFraco.jaEstaoLeves')}</p>
            )}
            {!estado.tabela && <p className="text-texto-suave">{t('pcFraco.soDistancias')}</p>}
            <p className="text-texto-suave">{t('pcFraco.daParaVoltar')}</p>
          </div>
        </Dialogo>
      )}
    </GrupoConfig>
  )
}
