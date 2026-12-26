# Capturas do README

As imagens que o README.md (português) e o README.en.md (inglês) usam ficam nesta pasta (`docs/assets/`). Todas já estão prontas. Para trocar uma, salve a nova com o mesmo nome e rode `node docs/ferramentas/verificar-links.mjs`: se alguma listada aqui sumir, ele mostra como **pendente**.

## Como tirar de novo

- As quatro telas (`pt-*` e `en-*` de painel, jogar, mods e convites) saem de um roteiro automático, sem internet e com dados de exemplo: servidor desligado, nenhuma conta conectada e os endereços cobertos.
- Janela do app **maximizada** num monitor de 1920 × 1080, com "Reduzir animações" e "Vidro leve" desligados.
- Idioma do app: pt-BR para os arquivos `pt-*` e en-US para os `en-*` (engrenagem › Idioma / Language), com a mesma cena nas duas línguas.
- **Nunca ligue o servidor para as capturas:** ligado, o app mostra o seu IP em vários lugares.
- Use um servidor de exemplo com nome neutro ("Servidor da Turma" / "Friends Server"). Cubra o código, o link e os endereços na tela Convites. Nada de caminho com o seu usuário do Windows, IP ou nicks reais.

## Lista

| Arquivo                             | Tela                                                                                                   | Fundo         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------- |
| `docs/assets/pt-painel.png`         | Servidor › Visão geral com o servidor desligado                                                        | Dia           |
| `docs/assets/en-painel.png`         | O mesmo, em inglês                                                                                     | Dia           |
| `docs/assets/pt-jogar.png`          | Instalação › Visão geral, com o JOGAR                                                               | Dia           |
| `docs/assets/en-jogar.png`          | O mesmo, em inglês                                                                                     | Dia           |
| `docs/assets/pt-mods.png`           | Explorar, instalando no servidor                                                                       | Dia           |
| `docs/assets/en-mods.png`           | O mesmo, em inglês                                                                                     | Dia           |
| `docs/assets/pt-convites.png`       | Servidor › Configurações › Conexão › Convites, com os endereços cobertos                               | Dia           |
| `docs/assets/en-convites.png`       | O mesmo, em inglês                                                                                     | Dia           |
| `docs/assets/pix-qr.png`            | Só o QR Code do Pix (o dono gerou no app do banco; nunca redimensionar com suavização nem recomprimir) | —             |
| `docs/assets/pix-apoie-pt.png`      | Cartão em português com o QR do Pix, usado na seção "Apoie o projeto" do README                        | —             |
| `docs/assets/sponsors-apoie-en.png` | Cartão em inglês do GitHub Sponsors (sem QR), usado na seção em inglês quando o Sponsors estiver ativo | —             |

## Outros arquivos desta pasta

- `logo.svg`: cópia da logo com contorno (`build/logo/hubsquare-logo-claro.svg`), usada no topo dos READMEs. Ela aparece bem no GitHub claro e no escuro.
- `docs/marca/social-preview.png`: prévia social de 1280 × 640 (como subir no GitHub: [docs/CONFIGURAR-GITHUB.md](../CONFIGURAR-GITHUB.md)).
- `docs/marca/wordmark-claro.png` e `docs/marca/wordmark-escuro.png`: o nome HubSquare para tema claro e escuro do GitHub.
