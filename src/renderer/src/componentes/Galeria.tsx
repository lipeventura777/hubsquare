import { useState } from 'react'
import { IconeConfiguracoes, IconeMods, IconeServidor } from '../icones'
import type { TemaEfetivo } from '../../../shared/temaRegras'
import {
  Abas,
  Aviso,
  Botao,
  BotaoIcone,
  CaixaSelecao,
  Campo,
  Cartao,
  Dialogo,
  EstadoVazio,
  EtiquetaFiltro,
  Giro,
  Interruptor,
  LinhaLista,
  OpcaoRadio,
  PainelLateral,
  Segmentado,
  Selecao,
  Selo
} from './ui'
import type { Variante } from './estilos'

// Vitrine dos componentes base (Passo 53, DESIGN.md seção 5): cada componente com todos os estados,
// nos três temas lado a lado. Só existe em desenvolvimento e no build dos prints (VITE_VITRINE=1):
// abrir com #galeria. Os estados "passar o mouse", "foco" e "pressionado" ficam parados pelo
// data-estado (main.css, variantes passar e apertar). Textos fixos de propósito: tela de quem
// desenvolve, fora do app instalado.

const TEMAS: { tema: TemaEfetivo; nome: string }[] = [
  { tema: 'minecraft', nome: 'Minecraft' },
  { tema: 'escuro', nome: 'Escuro' },
  { tema: 'claro', nome: 'Claro' }
]

const ESTADOS: { estado?: string; nome: string }[] = [
  { nome: 'Normal' },
  { estado: 'hover', nome: 'Mouse em cima' },
  { estado: 'foco', nome: 'Foco' },
  { estado: 'pressionado', nome: 'Pressionado' }
]

const VARIANTES: { variante: Variante; nome: string }[] = [
  { variante: 'primario', nome: 'Primário' },
  { variante: 'secundario', nome: 'Secundário' },
  { variante: 'fantasma', nome: 'Fantasma' },
  { variante: 'perigo', nome: 'Perigo' }
]

export default function Galeria(): React.JSX.Element {
  return (
    <div data-testid="vitrine-componentes" className="h-screen overflow-auto bg-black">
      {/* A grade fica dentro da rolagem: as colunas crescem com o conteúdo, cada uma com o seu fundo. */}
      <div className="grid min-h-full grid-cols-3">
        {TEMAS.map((t) => (
          <ColunaDoTema key={t.tema} {...t} />
        ))}
      </div>
    </div>
  )
}

function Grupo({
  titulo,
  children
}: {
  titulo: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-cartao font-bold">{titulo}</h2>
      {children}
    </section>
  )
}

function Linha({ nome, children }: { nome: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-selo text-muted">{nome}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

function ColunaDoTema({ tema, nome }: { tema: TemaEfetivo; nome: string }): React.JSX.Element {
  const [ligado, setLigado] = useState(true)
  const [marcada, setMarcada] = useState(true)
  const [radio, setRadio] = useState('a')
  const [aba, setAba] = useState('geral')
  const [tamanho, setTamanho] = useState<number>(1)
  const [filtro, setFiltro] = useState('tudo')
  const [dialogo, setDialogo] = useState(false)
  const [painel, setPainel] = useState(false)
  const [loader, setLoader] = useState('fabric')

  return (
    <div
      data-tema={tema}
      data-testid={`vitrine-${tema}`}
      className={`min-h-full ${tema === 'minecraft' ? 'banner-padrao' : 'bg-fundo'}`}
    >
      <div className="flex min-h-full flex-col gap-8 bg-[var(--painel-conteudo)] p-6 text-texto">
        <h1 className="texto-pixel text-titulo font-bold">{nome}</h1>

        <Grupo titulo="Botão">
          {VARIANTES.map((v) => (
            <Linha key={v.variante} nome={v.nome}>
              {ESTADOS.map((e) => (
                <Botao key={e.nome} variante={v.variante} data-estado={e.estado} tamanho="pequeno">
                  {e.nome}
                </Botao>
              ))}
              <Botao
                variante={v.variante}
                tamanho="pequeno"
                disabled
                title="Motivo: falta escolher a versão"
              >
                Desabilitado
              </Botao>
              <Botao variante={v.variante} tamanho="pequeno" carregando>
                Carregando
              </Botao>
            </Linha>
          ))}
          <Linha nome="Tamanho normal e JOGAR">
            <Botao variante="primario">Criar servidor</Botao>
            <Botao>Importar</Botao>
            <Botao variante="primario" tamanho="grande">
              Jogar
            </Botao>
          </Linha>
          <Linha nome="Botão de ícone">
            {ESTADOS.map((e) => (
              <BotaoIcone key={e.nome} rotulo={e.nome} data-estado={e.estado}>
                <IconeConfiguracoes />
              </BotaoIcone>
            ))}
            <BotaoIcone rotulo="Desabilitado" disabled>
              <IconeConfiguracoes />
            </BotaoIcone>
          </Linha>
        </Grupo>

        <Grupo titulo="Campo de texto">
          <Campo aria-label="Normal" placeholder="Nome do servidor" />
          <Campo aria-label="Mouse em cima" placeholder="Mouse em cima" data-estado="hover" />
          <Campo aria-label="Foco" defaultValue="Ilha Criativa" data-estado="foco" />
          <Campo aria-label="Desabilitado" placeholder="Desabilitado" disabled />
          <div className="relative">
            <Campo aria-label="Carregando" defaultValue="sodium" aria-busy="true" />
            <Giro className="absolute top-1/2 right-3 -translate-y-1/2 text-texto-suave" />
          </div>
        </Grupo>

        <Grupo titulo="Seletor">
          {ESTADOS.map((e) => (
            <Selecao
              key={e.nome}
              aria-label={`Loader, ${e.nome}`}
              value={loader}
              onChange={(ev) => setLoader(ev.target.value)}
              estado={e.estado}
            >
              <option value="fabric">Fabric</option>
              <option value="forge">Forge</option>
              <option value="neoforge">NeoForge</option>
              <option value="quilt">Quilt</option>
            </Selecao>
          ))}
          <Selecao aria-label="Loader desabilitado" disabled value="fabric">
            <option value="fabric">Desabilitado</option>
          </Selecao>
        </Grupo>

        <Grupo titulo="Abas e seletor segmentado">
          <Abas
            rotulo="Abas"
            abas={[
              { id: 'geral', nome: 'Visão geral' },
              { id: 'conteudo', nome: 'Conteúdo', contador: 120 },
              { id: 'console', nome: 'Console' }
            ]}
            ativa={aba}
            aoEscolher={setAba}
          />
          <Segmentado
            rotulo="Tamanho da interface"
            opcoes={[0.9, 1, 1.15, 1.3].map((v) => ({ valor: v, nome: `${Math.round(v * 100)}%` }))}
            valor={tamanho}
            aoMudar={setTamanho}
          />
        </Grupo>

        <Grupo titulo="Selo e etiqueta de filtro">
          <div className="flex flex-wrap gap-2">
            <Selo>Fabric 1.21.1</Selo>
            <Selo tom="destaque">Em dia</Selo>
            <Selo tom="play">PlaySquare</Selo>
            <Selo tom="aviso">Nova versão</Selo>
            <Selo tom="perigo">Problema</Selo>
          </div>
          <div className="flex flex-wrap gap-2">
            {['tudo', 'mods', 'datapacks'].map((f) => (
              <EtiquetaFiltro
                key={f}
                ativa={filtro === f}
                aoClicar={() => setFiltro(f)}
                contagem={f === 'tudo' ? 124 : 12}
              >
                {f === 'tudo' ? 'Tudo' : f === 'mods' ? 'Mods' : 'Datapacks'}
              </EtiquetaFiltro>
            ))}
          </div>
        </Grupo>

        <Grupo titulo="Interruptor">
          <Linha nome="Ligado, desligado, mouse, foco, pressionado e desabilitado">
            <Interruptor rotulo="Ligado" ligado={ligado} aoMudar={setLigado} />
            <Interruptor rotulo="Desligado" ligado={false} aoMudar={() => {}} />
            <Interruptor rotulo="Mouse em cima" ligado={false} aoMudar={() => {}} estado="hover" />
            <Interruptor rotulo="Foco" ligado aoMudar={() => {}} estado="foco" />
            <Interruptor rotulo="Pressionado" ligado aoMudar={() => {}} estado="pressionado" />
            <Interruptor
              rotulo="Desabilitado"
              ligado={false}
              aoMudar={() => {}}
              disabled
              motivo="Desligue o servidor antes"
            />
          </Linha>
        </Grupo>

        <Grupo titulo="Caixa de seleção e rádio">
          <div className="grid grid-cols-2 gap-x-4">
            <CaixaSelecao marcada={marcada} aoMudar={setMarcada}>
              Marcada
            </CaixaSelecao>
            <OpcaoRadio nome={`r-${tema}`} marcada={radio === 'a'} aoEscolher={() => setRadio('a')}>
              Escolhida
            </OpcaoRadio>
            <CaixaSelecao marcada={false} aoMudar={() => {}} estado="hover">
              Mouse em cima
            </CaixaSelecao>
            <OpcaoRadio
              nome={`r-${tema}`}
              marcada={radio === 'b'}
              aoEscolher={() => setRadio('b')}
              estado="hover"
            >
              Mouse em cima
            </OpcaoRadio>
            <CaixaSelecao marcada aoMudar={() => {}} estado="foco">
              Foco
            </CaixaSelecao>
            <OpcaoRadio nome={`r2-${tema}`} marcada aoEscolher={() => {}} estado="foco">
              Foco
            </OpcaoRadio>
            <CaixaSelecao
              marcada={false}
              aoMudar={() => {}}
              disabled
              motivo="Só com o servidor desligado"
            >
              Desabilitada
            </CaixaSelecao>
            <OpcaoRadio nome={`r3-${tema}`} marcada={false} aoEscolher={() => {}} disabled>
              Desabilitado
            </OpcaoRadio>
          </div>
        </Grupo>

        <Grupo titulo="Linha de lista">
          <LinhaLista
            icone={
              <span className="flex h-12 w-12 items-center justify-center rounded-(--raio-pequeno) bg-[#7c3aed] text-on-dark">
                <IconeServidor />
              </span>
            }
            titulo="Aventura Mágica"
            descricao="Modpack · 120 mods · ligado"
            escolhida
            aoAbrir={() => {}}
            acoes={<Botao tamanho="pequeno">Desligar</Botao>}
          />
          <LinhaLista
            icone={
              <span className="flex h-12 w-12 items-center justify-center rounded-(--raio-pequeno) bg-superficie-2">
                <IconeMods />
              </span>
            }
            titulo="Um nome bem comprido de servidor que não cabe inteiro na linha da lista"
            descricao="Minecraft puro · desligado"
            aoAbrir={() => {}}
            acoes={
              <Botao tamanho="pequeno" variante="primario">
                Ligar
              </Botao>
            }
          />
        </Grupo>

        <Grupo titulo="Cartão">
          <div className="grid grid-cols-2 gap-3">
            <Cartao>
              <p className="font-bold">Cartão</p>
              <p className="text-secundario text-muted">Texto de apoio do cartão.</p>
            </Cartao>
            <Cartao escolhido>
              <p className="font-bold">Escolhido</p>
              <p className="text-secundario text-muted">Borda em --destaque.</p>
            </Cartao>
          </div>
        </Grupo>

        <Grupo titulo="Aviso e estado vazio">
          <Aviso tipo="atencao">Último backup há 9 dias.</Aviso>
          <Aviso tipo="sucesso">Backup feito.</Aviso>
          <Cartao>
            <EstadoVazio
              icone={<IconeMods />}
              titulo="Nenhum mod ainda"
              texto="Adicione mods pelo Explorar."
            >
              <Botao variante="primario">Adicionar conteúdo</Botao>
            </EstadoVazio>
          </Cartao>
        </Grupo>

        <Grupo titulo="Painel lateral e diálogo">
          <Linha nome="Abrem por cima, com o véu atrás">
            <Botao data-testid={`abrir-painel-${tema}`} onClick={() => setPainel(true)}>
              Abrir painel lateral
            </Botao>
            <Botao data-testid={`abrir-dialogo-${tema}`} onClick={() => setDialogo(true)}>
              Abrir diálogo
            </Botao>
          </Linha>
        </Grupo>
      </div>

      {painel && (
        <PainelLateral
          rotulo="Sodium"
          aoFechar={() => setPainel(false)}
          cabecalho={
            <div>
              <h2 className="texto-pixel text-lg font-bold">Sodium</h2>
              <p className="text-secundario text-muted">CaffeineMC · Modrinth</p>
            </div>
          }
          rodape={
            <>
              <Botao variante="perigo">Remover</Botao>
              <Botao>Página completa</Botao>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <Aviso tipo="atencao">
              <span className="flex-1">Nova versão: 0.6.3</span>
              <Botao tamanho="pequeno" variante="primario">
                Atualizar
              </Botao>
            </Aviso>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-corpo">
              <dt className="text-muted">Veio de</dt>
              <dd>Modrinth</dd>
              <dt className="text-muted">Onde roda</dt>
              <dd>No jogo e no servidor</dd>
              <dt className="text-muted">Tamanho</dt>
              <dd>1,2 MB</dd>
            </dl>
          </div>
        </PainelLateral>
      )}
      <Dialogo
        aberto={dialogo}
        titulo="Apagar o servidor?"
        aoCancelar={() => setDialogo(false)}
        acao={{ rotulo: 'Apagar', variante: 'perigo', aoClicar: () => setDialogo(false) }}
      >
        <p>O mundo e os backups vão para a Lixeira. Dá para recuperar por lá.</p>
      </Dialogo>
    </div>
  )
}
