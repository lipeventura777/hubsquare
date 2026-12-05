import { Logo } from '../componentes/Logo'
import { useEffect, useState } from 'react'
import type { ErroTela } from '../../../shared/tipos'
import type { ModoApp } from '../../../shared/modoRegras'
import { MensagemErro } from '../componentes/MensagemErro'
import { Botao, Selo } from '../componentes/ui'
import { EscolhaDeTema } from '../aparencia/TelaAparencia'
import { useAparencia } from '../aparencia/useAparencia'
import { t } from '../../../shared/i18n'

// Primeira abertura (Fase M6; Passo 58, DESIGN.md seção 6.10.1): uma tela curta que explica o
// ServSquare e o PlaySquare, oferece os temas (Minecraft em destaque) e termina na escolha do modo.
// "Vou hospedar servidores" é o app completo; "Só vou jogar com amigos" mostra só o PlaySquare.
// Pular é o modo completo com o tema que estiver marcado. Depois da escolha ela não volta.
export function BoasVindas({
  sugerirAmigo,
  temConvite,
  aoEscolher
}: {
  sugerirAmigo: boolean
  temConvite: boolean
  aoEscolher: (modo: ModoApp) => Promise<ErroTela | null>
}): React.JSX.Element {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroTela | null>(null)
  const { aparencia, mudar } = useAparencia()

  // Esta tela já oferece os temas: o aviso do canto (OfertaMinecraft) não precisa aparecer.
  const oferecer = aparencia?.oferecerMinecraft
  useEffect(() => {
    if (oferecer) mudar({ oferecerMinecraft: false })
  }, [oferecer, mudar])

  async function escolher(modo: ModoApp): Promise<void> {
    setOcupado(true)
    const e = await aoEscolher(modo)
    setOcupado(false)
    setErro(e)
  }

  const opcoes: { modo: ModoApp; titulo: string; texto: string }[] = [
    {
      modo: 'amigo',
      titulo: t('boasVindas.soVouJogarComAmigos'),
      texto: t('boasVindas.entreNoServidorDeUm')
    },
    {
      modo: 'completo',
      titulo: t('boasVindas.vouHospedarServidores'),
      texto: t('boasVindas.crieConfigureELigueServidores')
    }
  ]
  // Aberto por um convite: o modo amigo vem primeiro e em destaque.
  const ordem = sugerirAmigo ? opcoes : [opcoes[1], opcoes[0]]

  return (
    <main className="flex h-screen justify-center overflow-auto p-6 text-texto">
      <div className="my-auto flex w-full max-w-[56rem] flex-col gap-5 rounded-(--raio-painel) border border-borda bg-superficie p-7">
        <header className="flex items-center gap-4">
          <Logo tamanho={56} />
          <div className="flex flex-col gap-1">
            <h1 className="texto-pixel text-titulo">{t('boasVindas.bemVindoAoHubsquare')}</h1>
            <p className="text-secundario text-texto-suave">{t('boasVindas.duasAreas')}</p>
          </div>
        </header>

        <dl className="grid gap-3 min-[720px]:grid-cols-2">
          <div className="flex flex-col gap-1 rounded-(--raio-item) bg-superficie-2 p-4">
            <dt className="text-corpo font-bold">ServSquare</dt>
            <dd className="text-secundario text-texto-suave">{t('boasVindas.servSquareFaz')}</dd>
          </div>
          <div className="flex flex-col gap-1 rounded-(--raio-item) bg-superficie-2 p-4">
            <dt className="text-corpo font-bold">PlaySquare</dt>
            <dd className="text-secundario text-texto-suave">{t('boasVindas.playSquareFaz')}</dd>
          </div>
        </dl>

        <section aria-labelledby="bv-tema" className="flex flex-col gap-3">
          <h2 id="bv-tema" className="text-cartao font-bold">
            {t('boasVindas.escolhaOVisual')}
          </h2>
          <EscolhaDeTema sugerido="minecraft" compacta />
        </section>

        <section aria-labelledby="bv-modo" className="flex flex-col gap-3">
          <h2 id="bv-modo" className="text-cartao font-bold">
            {t('boasVindas.comoVoceVaiUsarO')}
          </h2>
          {sugerirAmigo && temConvite && (
            <p className="rounded-(--raio-pequeno) bg-superficie-2 px-4 py-3 text-secundario">
              {t('boasVindas.voceAbriuUmConviteEscolha')}
            </p>
          )}
          <div className="grid gap-3 min-[720px]:grid-cols-2">
            {ordem.map((o) => {
              const destaque = sugerirAmigo && o.modo === 'amigo'
              return (
                <button
                  key={o.modo}
                  type="button"
                  disabled={ocupado}
                  onClick={() => void escolher(o.modo)}
                  className={`flex flex-col gap-2 rounded-(--raio-item) border-2 bg-superficie p-5 text-left transition-colors duration-(--dur-fast) apertar:scale-[0.98] disabled:opacity-60 ${
                    destaque ? 'border-destaque' : 'border-borda passar:border-borda-campo'
                  }`}
                >
                  <span className="flex items-center gap-2 text-secao font-bold">
                    {o.titulo}
                    {destaque && <Selo tom="destaque">{t('boasVindas.sugerido')}</Selo>}
                  </span>
                  <span className="text-secundario text-texto-suave">{o.texto}</span>
                </button>
              )
            })}
          </div>
        </section>

        {erro && <MensagemErro erro={erro} />}
        <footer className="flex items-center justify-between gap-3">
          <p className="text-meta text-texto-suave">{t('boasVindas.daParaMudar')}</p>
          <Botao variante="fantasma" disabled={ocupado} onClick={() => void escolher('completo')}>
            {t('boasVindas.pular')}
          </Botao>
        </footer>
      </div>
    </main>
  )
}
