import './idioma' // Fase I1: primeiro de tudo, para os textos já saírem no idioma certo
import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { aplicarBiomaGuardado } from './aparencia/tema'
import { ErroGlobal, LimiteDeErro } from './componentes/ErroGlobal'
import { AvisoVersaoApp } from './componentes/AvisoVersaoApp'
import { AvisoPedido } from './componentes/AvisoPedido'
import { AvisoMigracao } from './componentes/AvisoMigracao'
import { RelatarGlobal } from './componentes/RelatarProblema'
import { LinkExternoGlobal } from './componentes/LinkExterno'

// Passo 35: soltar um arquivo fora das áreas de soltar não faz a janela abrir o arquivo.
// As áreas (Arquivos, Downloads necessários, Jogar e Banner) tratam o evento antes e chamam
// preventDefault; só o que sobra chega aqui.
// Só arrasto de arquivo ou de link: arrastar texto dentro de um campo continua normal.
const abreNaJanela = (e: DragEvent): boolean =>
  !e.defaultPrevented &&
  !!e.dataTransfer &&
  (e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes('text/uri-list'))
window.addEventListener('dragover', (e) => {
  if (!abreNaJanela(e)) return
  e.preventDefault()
  e.dataTransfer!.dropEffect = 'none'
})
window.addEventListener('drop', (e) => {
  if (abreNaJanela(e)) e.preventDefault()
})

// Antes de desenhar a tela, para não piscar o tema errado.
aplicarBiomaGuardado()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LimiteDeErro>
      <App />
    </LimiteDeErro>
    <ErroGlobal />
    <AvisoVersaoApp />
    <AvisoPedido />
    <AvisoMigracao />
    <RelatarGlobal />
    <LinkExternoGlobal />
  </StrictMode>
)
