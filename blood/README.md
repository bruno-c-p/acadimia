# Acadimia em Blood

O app inteiro reescrito em [Blood](https://github.com/anomalyco/blood) 0.0.19: regras, banco, login, servidor e telas. Fica ao lado do app atual e não mexe nele.

| Pasta | O que tem |
| --- | --- |
| `core` | Regras do treino e o que o servidor e o navegador dizem um ao outro. Sem I/O. |
| `app` | O que o app sabe, como reage e o HTML de cada tela. O mesmo código desenha no servidor e no navegador. |
| `server` | SQLite, passkeys, avisos ao vivo e a página, que já sai com o treino do dia. |
| `web` | `app` compilado pra WebAssembly. |
| `html` | HTML com escape automático. |
| `page` | O que não dá pra ser Blood: o script que liga o WebAssembly à página, o service worker, o CSS e o build. |

## Rodar

Precisa do Blood, de `clang-20`, `lld-20` e do `npm ci` na raiz.

```sh
cd blood
node page/build.mjs                          # dist/: o que vai pro navegador
blood build server --opt 3 -o dist/acadimia  # o servidor
dist/acadimia                                # http://localhost:5173
```

Configuração por variáveis de ambiente: `PORT`, `DATABASE` (arquivo do banco), `FILES` (a pasta `dist`), `SITE_URL` (endereços separados por vírgula) e `RP_ID` (domínio das passkeys). Fora do localhost, coloque um proxy com HTTPS na frente.

Construa o servidor e a página do mesmo código: as respostas vão em binário, e o servidor manda atualizar uma página de outro formato.

## Testar

```sh
blood check
blood test core && blood test html && blood test app && blood test server
```

## Antes de usar de verdade

- O Blood é pré-alfa, e a criptografia dele, que confere as passkeys, não foi auditada.
- Os dados e as passkeys do Convex ainda não são migrados.
- Precisa de um servidor com disco. A Vercel, onde o app está hoje, só serve os arquivos.
