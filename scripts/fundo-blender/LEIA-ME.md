# Cenas do fundo

Os 13 fundos do app são cenas de blocos montadas por script e renderizadas no Blender. O app usa só o resultado, em `src/renderer/src/fundo/cenas/`. O app nunca chama o Blender.

## O que cada arquivo faz

- `motor.py`: monta os blocos, faz a luz do jogo, põe as partículas paradas e exporta a câmera, os volumes e os emissores.
- `pos.py`: céu, nuvens, sol, sombra, bloom, reflexo, névoa e os mapas de profundidade e de luz. Grava o PNG, o JPG e o JSON da cena.
- `cena_<bioma>.py`: uma cena cada (diaClaro, dia, porDoSol, noite, mar, nether, cerejeira, caverna, deepDark, deserto, aurora, ametista e pantano).
- `estruturas.py`: lê o JSON de uma construção do jogo e põe os blocos na cena.
- `gerar.mjs`: roda as 13 cenas e copia para o app `<cena>.jpg`, `<cena>.json`, `<cena>_prof.png` e `<cena>_luz.png`.

## Texturas

As cenas usam o Pixel Perfection Legacy, de XSSheep e Nova Wostra, sob CC BY-SA 4.0. Baixe da página do autor (https://modrinth.com/resourcepack/pixel-perfection-legacy) e descompacte fora do repositório. O pacote nunca entra no repositório nem no instalador. A licença das imagens geradas está em `src/renderer/src/fundo/cenas/LICENCA.md`.

## Estruturas do jogo

Quatro cenas têm construções do Minecraft e leem a posição dos blocos de um JSON:

| Cena       | Arquivo          | Construção                |
| ---------- | ---------------- | ------------------------- |
| `mar`      | `monumento.json` | monumento oceânico        |
| `deepDark` | `cidade.json`    | cidade ancestral          |
| `aurora`   | `iglu.json`      | iglu                      |
| `porDoSol` | `planicie.json`  | casas da vila da planície |

Esses arquivos saem do jogo de quem gera a cena e nunca entram no repositório. Ponha os quatro numa pasta fora dele e aponte a variável `HUBSQUARE_ESTRUTURAS` para ela. Sem o arquivo, o `gerar.mjs` para antes de chamar o Blender e diz qual falta. As outras nove cenas não precisam disso.

## Gerar de novo

Precisa do Blender 5 e de uma placa de vídeo (o render usa a GPU).

```
set BLENDER=C:\caminho\do\blender.exe
set HUBSQUARE_ESTRUTURAS=C:\pasta\das\estruturas
node scripts/fundo-blender/gerar.mjs <pacote>\assets\minecraft\textures <pasta de trabalho> 1920 160
```

- `<pasta de trabalho>` fica fora do repositório. Lá ficam o `.blend`, os `.exr` e o PNG de cada cena.
- Para uma cena só, ponha o nome no fim: `... 1920 160 nether`.
- Para um teste rápido, use `480 8`.
- A pasta de texturas também pode vir da variável `HUBSQUARE_TEXTURAS`.

Cada cena leva alguns minutos numa GTX 1660. O JPG sai com qualidade 86 (`JPG_QUALIDADE` muda isso). As 13 cenas juntas não podem passar de 6 MB (hoje somam 3,9 MB).
