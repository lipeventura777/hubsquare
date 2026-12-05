import { Botao } from '../componentes/ui'
import { useAparencia } from './useAparencia'
import { t } from '../../../shared/i18n'

// Passo 53: numa instalação nova o app segue o Windows (Escuro ou Claro). Na primeira abertura,
// um aviso pequeno no canto oferece o tema Minecraft, uma vez só.
export function OfertaMinecraft(): React.JSX.Element | null {
  const { aparencia, mudar } = useAparencia()
  if (!aparencia?.oferecerMinecraft) return null
  return (
    <section
      role="region"
      aria-label={t('tema.ofertaTitulo')}
      className="anim-aviso fixed right-4 bottom-4 z-(--z-avisos) flex w-[24rem] max-w-[calc(100vw-32px)] flex-col gap-3 rounded-(--raio-item) border border-borda bg-flutuante p-4 text-texto shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)]"
    >
      <h2 className="text-corpo font-bold">{t('tema.ofertaTitulo')}</h2>
      <p className="text-secundario text-muted">{t('tema.ofertaTexto')}</p>
      <div className="flex justify-end gap-2">
        <Botao variante="fantasma" onClick={() => mudar({ oferecerMinecraft: false }, true)}>
          {t('tema.ofertaAgoraNao')}
        </Botao>
        <Botao
          variante="primario"
          onClick={() => mudar({ temaApp: 'minecraft', oferecerMinecraft: false }, true)}
        >
          {t('tema.ofertaUsar')}
        </Botao>
      </div>
    </section>
  )
}
