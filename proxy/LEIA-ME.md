# Proxy do CurseForge

Este é o pedaço do HubSquare que guarda a chave da API do CurseForge. O app não tem a chave. Ele fala com este proxy, e o proxy fala com o CurseForge.

## O que ele faz

- Guarda a chave como segredo no Cloudflare. Ela nunca vai para o repositório, para o instalador nem para o app.
- Aceita só as rotas que o app usa (busca, detalhes de mod, lista de arquivos, categorias), a rota `GET /status` e a rota `GET /download/...`. Todo o resto responde 404.
- A rota `/download` existe porque o CurseForge passou a pedir a chave também para baixar os arquivos da CDN dele. O app pede o arquivo ao proxy, o proxy busca na CDN com a chave e entrega. Só vale para `edge.forgecdn.net` e `mediafilez.forgecdn.net`, e só para arquivos `.jar` e `.zip`.
- Só atende quem se apresenta como HubSquare (o User-Agent do app). Esse mesmo User-Agent vai para o CurseForge, então ele sabe quem está pedindo.
- Limita 60 pedidos por minuto por IP na API e 600 por minuto nos downloads (um modpack grande baixa centenas de arquivos em poucos minutos).
- Não guarda nada: sem cache, sem registro de IP, sem registro da chave.
- A rota `/status` diz se a chave já foi colocada. Enquanto não foi, responde `{"ativo": false}` e o app mostra o CurseForge como "em breve".

Quando a chave chegar, você coloca ela aqui (passo 4) e o CurseForge aparece nos apps que já estão instalados. Não precisa lançar versão nova.

## Comandos

Rode tudo dentro da pasta `proxy/`.

1. Instalar as ferramentas (só na primeira vez):

   ```
   npm install
   ```

   Se o npm avisar de scripts pendentes (esbuild, workerd), pode seguir. Se o deploy reclamar disso, rode `npm approve-scripts` e tente de novo.

2. Entrar na sua conta do Cloudflare (abre o navegador):

   ```
   npx wrangler login
   ```

3. Publicar:

   ```
   npx wrangler deploy
   ```

   No fim, o comando mostra o endereço do proxy, algo como `https://hubsquare-curseforge.SEU-NOME.workers.dev`. Esse endereço vai para o app (`src/shared/proxyCurseForge.ts`). Ele não é segredo.

4. Colocar a chave quando ela chegar (o comando pergunta o valor; cole a chave e dê Enter):

   ```
   npx wrangler secret put CURSEFORGE_API_KEY
   ```

   O Cloudflare publica de novo sozinho, com a chave.

5. Ver os logs ao vivo (Ctrl+C para sair):

   ```
   npx wrangler tail
   ```

   Os logs só dizem o tipo do evento e o número do status (por exemplo `recusado 403` ou `limite 429`). Nunca aparece chave, IP ou endereço.

6. Mudar o limite de pedidos: abra `wrangler.toml`, troque `limit` (quantos pedidos) e `period` (por quantos segundos; só vale 10 ou 60) e publique de novo com `npx wrangler deploy`. Há dois limites: `LIMITADOR` (API) e `LIMITADOR_DOWNLOADS` (downloads).

## Testar à mão

O proxy recusa quem não é o HubSquare, então o teste leva um User-Agent. Troque o endereço pelo seu:

```
curl -A "HubSquare/1.5.2" https://hubsquare-curseforge.SEU-NOME.workers.dev/status
```

Antes da chave, responde `{"ativo":false}`. Depois, `{"ativo":true}`.

Uma rota fora da lista dá 404:

```
curl -A "HubSquare/1.5.2" -i https://hubsquare-curseforge.SEU-NOME.workers.dev/v1/games
```

## Quem usa e o que declarar

No formulário da Overwolf, diga que o HubSquare usa este proxy, que ele repassa o User-Agent do app e que ele não guarda nada dos dados do CurseForge.

## Cuidados com a conta

Quem entra na sua conta do Cloudflare pode trocar o Worker e ler a chave. Ligue a verificação em duas etapas na conta (Cloudflare › My Profile › Authentication).

O User-Agent do HubSquare não é segredo, então qualquer pessoa pode imitá-lo. O que protege a chave é a lista de rotas, o formato dos corpos e o limite de pedidos por IP, não o User-Agent. Se o consumo da chave subir sem motivo, diminua o `limit` no `wrangler.toml` ou tire a chave com `npx wrangler secret delete CURSEFORGE_API_KEY` (o `/status` volta a `false` e o app mostra o CurseForge como "em breve").

## Limites do plano grátis

O plano grátis do Workers atende 100.000 pedidos por dia. O limite de pedidos por IP deste proxy usa o recurso `ratelimits` do Cloudflare. Se o `wrangler deploy` reclamar dele no seu plano, avise antes de mexer em qualquer coisa.

## Os arquivos

- `src/index.ts`: o Worker (recebe o pedido, aplica o limite, repassa; os downloads são entregues em stream).
- `src/roteador.ts`: as regras (quais rotas, quais cabeçalhos). Tem teste no app: `npm test`, na pasta principal.
- `wrangler.toml`: o nome do Worker e o limite de pedidos.
