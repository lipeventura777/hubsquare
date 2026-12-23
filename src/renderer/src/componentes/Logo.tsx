import { svgDaLogo } from '../../../shared/marcaRegras'

// Marca do HubSquare (DESIGN.md 1.1): os dois quadrados, desenhados pela regra de
// src/shared/marcaRegras.ts no tamanho exato (cada borda num pixel inteiro). O contorno do quadrado
// âmbar vem do tema (--logo-contorno-ambar): escuro no Claro, onde o âmbar sozinho não chega a 3:1
// sobre a barra, e da cor do próprio âmbar (invisível) no Escuro e no Minecraft.
const svg = (tamanho: number): string =>
  svgDaLogo('clara', tamanho, { contorno: 'CONTORNO' }).replace(
    'fill="CONTORNO"',
    'style="fill:var(--logo-contorno-ambar)"'
  )

export function Logo({ tamanho }: { tamanho: number }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-logo="dois-quadrados"
      className="inline-block shrink-0 select-none"
      style={{ width: tamanho, height: tamanho }}
      // O SVG sai da regra do próprio app, não vem de fora.
      dangerouslySetInnerHTML={{ __html: svg(tamanho) }}
    />
  )
}

// "HubSquare" em Jersey 15: "Hub" no --marca-hub e "Square" no --marca-square do tema.
export function Wordmark({ className = '' }: { className?: string }): React.JSX.Element {
  return (
    <span
      className={`wordmark font-(family-name:--fonte-titulo) tracking-[0.01em] whitespace-nowrap ${className}`}
    >
      <span className="text-(--logo-nome-hub,var(--marca-hub))">Hub</span>
      <span className="text-(--logo-nome-square,var(--marca-square))">Square</span>
    </span>
  )
}
