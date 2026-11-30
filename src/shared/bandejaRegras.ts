import type { EstadoServidor } from './tipos'
import { t } from './i18n'

// Menu do ícone da bandeja (regras puras): quais itens aparecem e o que cada um faz, conforme o
// estado do servidor. O processo principal só liga cada ação à função certa (src/main/bandeja.ts).

export type AcaoBandeja = 'abrir' | 'ligarServidor' | 'desligarServidor' | 'relatar' | 'sair'

export type ItemBandeja =
  | { tipo: 'separador' }
  // acao null: item só de aviso (ligando ou desligando), sem clique.
  | { tipo: 'item'; rotulo: string; acao: AcaoBandeja | null; habilitado: boolean }

export function modeloDaBandeja(estado: EstadoServidor): ItemBandeja[] {
  const servidor: ItemBandeja =
    estado === 'desligado'
      ? {
          tipo: 'item',
          rotulo: t('p.bandeja.ligarServidor'),
          acao: 'ligarServidor',
          habilitado: true
        }
      : estado === 'ligado'
        ? {
            tipo: 'item',
            rotulo: t('p.bandeja.desligarServidor'),
            acao: 'desligarServidor',
            habilitado: true
          }
        : {
            tipo: 'item',
            rotulo: estado === 'ligando' ? t('p.bandeja.ligando') : t('p.bandeja.desligando'),
            acao: null,
            habilitado: false
          }
  return [
    { tipo: 'item', rotulo: t('p.bandeja.abrir'), acao: 'abrir', habilitado: true },
    servidor,
    { tipo: 'separador' },
    { tipo: 'item', rotulo: t('p.bandeja.relatarProblema'), acao: 'relatar', habilitado: true },
    { tipo: 'item', rotulo: t('p.bandeja.sair'), acao: 'sair', habilitado: true }
  ]
}

export function dicaDaBandeja(estado: EstadoServidor): string {
  return t('p.bandeja.hubsquareServidor', {
    v:
      estado === 'ligado'
        ? t('p.bandeja.ligado')
        : estado === 'desligado'
          ? t('p.bandeja.desligado')
          : estado
  })
}
