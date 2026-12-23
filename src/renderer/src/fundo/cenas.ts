import { useSyncExternalStore } from 'react'
import { temCena, type BiomaComCena, type CameraCena } from '../../../shared/camadaVivaRegras'
import type { Bioma } from '../../../shared/tipos'
import diaClaroImagem from './cenas/diaClaro.jpg'
import diaClaroProf from './cenas/diaClaro_prof.png'
import diaClaroLuz from './cenas/diaClaro_luz.png'
import diaClaroCamera from './cenas/diaClaro.json'
import diaImagem from './cenas/dia.jpg'
import diaProf from './cenas/dia_prof.png'
import diaLuz from './cenas/dia_luz.png'
import diaCamera from './cenas/dia.json'
import porDoSolImagem from './cenas/porDoSol.jpg'
import porDoSolProf from './cenas/porDoSol_prof.png'
import porDoSolLuz from './cenas/porDoSol_luz.png'
import porDoSolCamera from './cenas/porDoSol.json'
import noiteImagem from './cenas/noite.jpg'
import noiteProf from './cenas/noite_prof.png'
import noiteLuz from './cenas/noite_luz.png'
import noiteCamera from './cenas/noite.json'
import marImagem from './cenas/mar.jpg'
import marProf from './cenas/mar_prof.png'
import marLuz from './cenas/mar_luz.png'
import marCamera from './cenas/mar.json'
import netherImagem from './cenas/nether.jpg'
import netherProf from './cenas/nether_prof.png'
import netherLuz from './cenas/nether_luz.png'
import netherCamera from './cenas/nether.json'
import cerejeiraImagem from './cenas/cerejeira.jpg'
import cerejeiraProf from './cenas/cerejeira_prof.png'
import cerejeiraLuz from './cenas/cerejeira_luz.png'
import cerejeiraCamera from './cenas/cerejeira.json'
import cavernaImagem from './cenas/caverna.jpg'
import cavernaProf from './cenas/caverna_prof.png'
import cavernaLuz from './cenas/caverna_luz.png'
import cavernaCamera from './cenas/caverna.json'
import deepDarkImagem from './cenas/deepDark.jpg'
import deepDarkProf from './cenas/deepDark_prof.png'
import deepDarkLuz from './cenas/deepDark_luz.png'
import deepDarkCamera from './cenas/deepDark.json'
import desertoImagem from './cenas/deserto.jpg'
import desertoProf from './cenas/deserto_prof.png'
import desertoLuz from './cenas/deserto_luz.png'
import desertoCamera from './cenas/deserto.json'
import auroraImagem from './cenas/aurora.jpg'
import auroraProf from './cenas/aurora_prof.png'
import auroraLuz from './cenas/aurora_luz.png'
import auroraCamera from './cenas/aurora.json'
import ametistaImagem from './cenas/ametista.jpg'
import ametistaProf from './cenas/ametista_prof.png'
import ametistaLuz from './cenas/ametista_luz.png'
import ametistaCamera from './cenas/ametista.json'
import pantanoImagem from './cenas/pantano.jpg'
import pantanoProf from './cenas/pantano_prof.png'
import pantanoLuz from './cenas/pantano_luz.png'
import pantanoCamera from './cenas/pantano.json'

// Passos 76 e 78b: as treze cenas renderizadas no Blender (scripts/fundo-blender). A imagem, os mapas
// de profundidade e de luz e a câmera de cada uma entram no build como arquivos do app. O JSON
// sai do nosso script (tests/camadaVivaRegras confere o formato): a conversão é segura.
export interface ArquivosDaCena {
  imagem: string
  prof: string
  luz: string
  camera: CameraCena
}

export const CENAS: Record<BiomaComCena, ArquivosDaCena> = {
  diaClaro: {
    imagem: diaClaroImagem,
    prof: diaClaroProf,
    luz: diaClaroLuz,
    camera: diaClaroCamera as unknown as CameraCena
  },
  dia: {
    imagem: diaImagem,
    prof: diaProf,
    luz: diaLuz,
    camera: diaCamera as unknown as CameraCena
  },
  porDoSol: {
    imagem: porDoSolImagem,
    prof: porDoSolProf,
    luz: porDoSolLuz,
    camera: porDoSolCamera as unknown as CameraCena
  },
  noite: {
    imagem: noiteImagem,
    prof: noiteProf,
    luz: noiteLuz,
    camera: noiteCamera as unknown as CameraCena
  },
  mar: {
    imagem: marImagem,
    prof: marProf,
    luz: marLuz,
    camera: marCamera as unknown as CameraCena
  },
  nether: {
    imagem: netherImagem,
    prof: netherProf,
    luz: netherLuz,
    camera: netherCamera as unknown as CameraCena
  },
  cerejeira: {
    imagem: cerejeiraImagem,
    prof: cerejeiraProf,
    luz: cerejeiraLuz,
    camera: cerejeiraCamera as unknown as CameraCena
  },
  caverna: {
    imagem: cavernaImagem,
    prof: cavernaProf,
    luz: cavernaLuz,
    camera: cavernaCamera as unknown as CameraCena
  },
  deepDark: {
    imagem: deepDarkImagem,
    prof: deepDarkProf,
    luz: deepDarkLuz,
    camera: deepDarkCamera as unknown as CameraCena
  },
  deserto: {
    imagem: desertoImagem,
    prof: desertoProf,
    luz: desertoLuz,
    camera: desertoCamera as unknown as CameraCena
  },
  aurora: {
    imagem: auroraImagem,
    prof: auroraProf,
    luz: auroraLuz,
    camera: auroraCamera as unknown as CameraCena
  },
  ametista: {
    imagem: ametistaImagem,
    prof: ametistaProf,
    luz: ametistaLuz,
    camera: ametistaCamera as unknown as CameraCena
  },
  pantano: {
    imagem: pantanoImagem,
    prof: pantanoProf,
    luz: pantanoLuz,
    camera: pantanoCamera as unknown as CameraCena
  }
}

// Arquivo que não abriu (sumiu ou estragou): o bioma volta para o desenho de hoje, sem erro na
// tela, até o app abrir de novo.
const falhas = new Set<Bioma>()
const ouvintes = new Set<() => void>()
export function marcarFalha(b: Bioma): void {
  if (falhas.has(b)) return
  falhas.add(b)
  ouvintes.forEach((f) => f())
}
export const cenaUsavel = (b: Bioma): b is BiomaComCena => temCena(b) && !falhas.has(b)
// Re-renderiza quem usa quando uma cena falha.
export function useFalhasDasCenas(): number {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => falhas.size
  )
}
