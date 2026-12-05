// Temas do app (Passo 53, ESPEC-UI seção 3), sem DOM nem Electron: testado em
// tests/temaRegras.test.ts e tests/contrasteTemas.test.ts.

export const TEMAS_APP = ['minecraft', 'escuro', 'claro', 'sistema'] as const
export type TemaApp = (typeof TEMAS_APP)[number]
// O tema que a tela usa de fato ("sistema" vira escuro ou claro pelo Windows).
export type TemaEfetivo = Exclude<TemaApp, 'sistema'>

export const ehTemaApp = (v: unknown): v is TemaApp => TEMAS_APP.includes(v as TemaApp)

export function temaEfetivo(escolha: TemaApp, windowsEscuro: boolean): TemaEfetivo {
  if (escolha === 'sistema') return windowsEscuro ? 'escuro' : 'claro'
  return escolha
}

// Tema ao ler as preferências. Quem já usa o app (tem algum arquivo de dados) e ainda não escolheu
// fica no Minecraft, que era o visual de antes. Instalação nova segue o Windows e oferece o
// Minecraft uma vez (oferecerMinecraft).
export function temaAoLer(
  salvo: unknown,
  jaUsaOApp: boolean
): { tema: TemaApp; oferecerMinecraft: boolean } {
  if (ehTemaApp(salvo)) return { tema: salvo, oferecerMinecraft: false }
  return jaUsaOApp
    ? { tema: 'minecraft', oferecerMinecraft: false }
    : { tema: 'sistema', oferecerMinecraft: true }
}

// Tamanho da interface: o zoom da janela do Electron.
export const TAMANHOS_INTERFACE = [0.9, 1, 1.15, 1.3] as const
export type TamanhoInterface = (typeof TAMANHOS_INTERFACE)[number]
export const tamanhoValido = (v: unknown): TamanhoInterface =>
  TAMANHOS_INTERFACE.includes(v as TamanhoInterface) ? (v as TamanhoInterface) : 1

// Processo principal: menus, barras de rolagem e campos nativos seguem o tema. "sistema" deixa o
// Windows decidir, e a tela lê isso pelo prefers-color-scheme.
export const fonteDoTemaNativo = (tema: TemaApp): 'system' | 'dark' | 'light' =>
  tema === 'sistema' ? 'system' : tema === 'claro' ? 'light' : 'dark'

// Cor da janela antes de a tela desenhar (a mesma do --fundo; no Minecraft, a do céu do Dia).
export const corDaJanela = (tema: TemaEfetivo): string =>
  tema === 'claro' ? '#f3f4f6' : tema === 'escuro' ? '#0e1014' : '#6a8fae'

// ---------- Pares de contraste (conferidos em tests/contrasteTemas.test.ts) ----------

// Camadas de cada superfície, de baixo para cima, por cima do fundo. No Escuro e no Claro elas são
// sólidas; no Minecraft, translúcidas sobre o céu (o teste usa branco, preto e os céus).
export const CAMADAS: Record<string, string[]> = {
  fundo: ['--fundo'],
  barra: ['--fundo', '--barra'],
  conteudo: ['--fundo', '--painel-conteudo'],
  superficie: ['--fundo', '--painel-conteudo', '--superficie'],
  'superficie-2': ['--fundo', '--painel-conteudo', '--superficie', '--superficie-2'],
  flutuante: ['--fundo', '--painel-conteudo', '--flutuante'],
  'flutuante-modal': ['--fundo', '--painel-conteudo', '--veu', '--flutuante']
}

// Texto: 4,5:1 em toda superfície.
export const TEXTOS = [
  '--texto',
  '--texto-suave',
  '--destaque',
  '--play',
  '--sucesso',
  '--aviso',
  '--perigo'
]
// Ícones e bordas de campo: 3:1 em toda superfície.
export const NAO_TEXTO = ['--borda-campo', '--foco']

export const ALVO_TEXTO = 4.5
export const ALVO_NAO_TEXTO = 3
