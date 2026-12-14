# Acadimia

[![check](https://github.com/bruno-c-p/acadimia/actions/workflows/check.yml/badge.svg)](https://github.com/bruno-c-p/acadimia/actions/workflows/check.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)

PWA de disputa de treino entre amigos. O admin monta o treino do dia, todo
mundo executa, e o ranking é por volume: carga × repetições, somando todas as
séries de todos os exercícios.

**App:** https://acadimia.brunocardozo.com.br

## O que dá pra fazer

- **Treino do dia:** o admin do grupo monta os exercícios e o número de séries; dá pra reordenar, editar sem perder o que já foi lançado e copiar o treino de outro dia. Enquanto digita o nome, o app sugere os exercícios que o grupo já usou, pra manter recordes e histórico juntos.
- **Registrar séries rápido:** a carga e as reps já vêm com o que você fez da última vez, e o botão de salvar fica sempre no pé da tela. Também dá pra corrigir séries de dias passados.
- **Ranking por volume:** hoje, semana e geral, com pódio e barras proporcionais ao volume de cada um.
- **Perfil:** volume total, melhor dia, sequência de treinos e recordes por exercício.
- **Compartilhar:** gera a imagem do treino ou do ranking em formato quadrado ou de Stories.
- **Retrospectiva:** no Perfil, um card do mês ou do ano com volume total, exercício favorito, maior carga, recordes batidos e quem mais treinou no grupo (no solo, o melhor dia).
- **Grupos:** entrar por convite, sair, remover membro e passar o admin.
- **Treino solo:** treinar sozinho, sem grupo nem ranking, montando o treino na hora. Dá pra importar o histórico do Hevy (CSV de treinos), com os nomes dos exercícios em português.
- **Funciona com sinal ruim:** as séries ficam guardadas no celular e sobem quando a conexão volta.
- **Sem senha:** login com passkey (Face ID, digital ou PIN do celular).

## Tecnologias

- Componentes escritos em [React](https://react.dev) e rodando em [Preact](https://preactjs.com) (`preact/compat`, um décimo do tamanho do react-dom), com [Vite](https://vite.dev) e [Tailwind CSS 4](https://tailwindcss.com), instalável como PWA ([vite-plugin-pwa](https://vite-pwa-org.netlify.app))
- [Convex](https://convex.dev) como backend e banco, com [Convex Auth](https://labs.convex.dev/auth) e passkeys
- [Vitest](https://vitest.dev), [convex-test](https://www.npmjs.com/package/convex-test) e [fast-check](https://fast-check.dev) para testes, incluindo testes de propriedade
- [oxlint](https://oxc.rs) e TypeScript no CI

## Estrutura

```
src/screens/   telas do app (Hoje, Ranking, Perfil, Montar, convite, login)
src/lib/       regras do cliente: placar, fila offline, imagem de compartilhar
src/fonts/     Inter e Barlow Condensed, recortadas por scripts/subset-fonts.sh e divididas em núcleo + estendida por scripts/split-fonts.py
sobre/         landing page pra quem ainda não entrou
convex/        backend: schema, consultas, mutações e testes
```

## Visual

Tudo que aparece na tela sai de poucos valores, declarados no `@theme` de `src/index.css`:

- **5 cores:** fundo, superfície, giz (texto), apoio e lima. Lima preenchida é o ponto focal da tela, um por tela; texto em lima é "você".
- **Espaço:** 4, 8, 12, 16, 24, 32 e 48 px. Controles têm 44 ou 56 px de altura.
- **Texto:** Inter em 13 e 16 px; Barlow Condensed em 20, 28, 40 e 64 px pra número e título.

O Tailwind fica restrito a essas escalas: uma classe fora delas não gera CSS, e `src/lib/tokens.test.ts` falha se alguma aparecer no código. As peças que as telas dividem (linha de lista, bloco de destaque, botões, campo, abas) estão em `src/lib/ui.tsx`.

## Internet fraca

- O `index.html` já traz o CSS e o esqueleto da tela Hoje: aparece antes de
  qualquer outro arquivo chegar.
- Ele também abre o websocket do Convex na hora; `src/lib/convex.ts` entrega
  essa conexão pro cliente quando o JavaScript termina de baixar.
- Só a tela Hoje vem no carregamento inicial. As outras carregam sob demanda e
  são baixadas assim que o app fica ocioso.
- Preact, Convex e o login ficam num arquivo `vendor` separado, que só muda
  quando as bibliotecas mudam: depois de um deploy o celular baixa de novo só o
  código do app.

## Rodar localmente

```bash
npm install
npx convex dev   # backend; sem conta, escolha "Start without an account"
npm run dev      # app em http://localhost:5173
npm run check    # lint, tipos e testes (o mesmo que o CI roda)
```

`npx convex dev` grava `VITE_CONVEX_URL` em `.env.local`.

## Publicar

1. Crie o projeto no Convex (`npx convex login` e `npx convex dev`) e publique
   o backend com `npx convex deploy`.
2. **Antes de qualquer pessoa criar conta**, configure o domínio do app no
   deployment de produção. Passkeys ficam presas a esse domínio para sempre:

   ```bash
   npx convex env set SITE_URL https://seu-dominio
   npx convex env set RP_ID seu-dominio
   ```

3. Faça o build com `npm run build` (usando o `VITE_CONVEX_URL` de produção) e
   hospede a pasta `dist` em qualquer hospedagem de arquivos estáticos com HTTPS.

## Limitações conhecidas

- Abrir o app do zero sem sinal mostra o treino de hoje como o celular viu da
  última vez (`src/lib/snapshot.ts`) e deixa registrar séries. O ranking da
  semana e geral, e a aba Montar, só carregam com conexão. Sem nenhuma visita
  no dia, aparece "Carregando" até o sinal voltar.
- Dá pra estar em vários grupos (troca na tela de convite), mas o ranking é por grupo: não há placar somando grupos.
- O "dia" do treino é a data do celular de cada um.

## Licença

[MIT](LICENSE)
