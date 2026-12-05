import type { Instalacao } from '../../../shared/tipos'
import { corDoNome } from './paineis'

// A capa nos temas Escuro e Claro (sem o bioma vivo): a imagem da instalação ou o degradê da cor
// do nome, o mesmo dos cartões de Instalações.
export function Capa({
  i,
  className = ''
}: {
  i: Instalacao
  className?: string
}): React.JSX.Element {
  const cor = corDoNome(i.nome)
  return i.imagem ? (
    <img src={i.imagem} alt="" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div
      aria-hidden="true"
      className={`h-full w-full ${className}`}
      style={{
        background: `linear-gradient(135deg, ${cor}, color-mix(in srgb, ${cor} 55%, black))`
      }}
    />
  )
}
