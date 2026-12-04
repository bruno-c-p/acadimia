# Acadimia

PWA de disputa de treino entre amigos. O admin monta o treino do dia, todo
mundo executa, e o ranking é por volume: carga × repetições, somando todas as
séries de todos os exercícios.

## Stack

- **App:** React + TypeScript + Vite, Tailwind, instalável como PWA (`vite-plugin-pwa`).
- **Backend:** [Convex](https://convex.dev) (banco, funções e tempo real).
- **Login:** Convex Auth com apelido + passkey, sem senha.

## Rodar localmente

```bash
npm install
npx convex dev   # backend; sem conta, escolha "Start without an account"
npm run dev      # app em http://localhost:5173
npm test         # regras de pontuação e permissões do backend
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

## Estrutura

- `convex/schema.ts`: grupos, membros, treinos, exercícios e séries.
- Entrar em grupo: o código só faz o pedido; o admin aceita ou recusa na tela de convite.
- `convex/groups.ts`, `workouts.ts`, `sets.ts`: funções do backend e permissões
  (só o admin monta treino; cada um só grava as próprias séries).
- `convex/ranking.ts`: ranking por volume na semana e no geral.
- `convex/totals.ts`: totais prontos que o Ranking e o Perfil leem em vez de
  somar todas as séries: por pessoa por dia (`dayTotals`), por treino
  (`workoutTotals`) e por pessoa no geral (`memberTotals`). Quem grava, muda ou
  apaga série, ou renomeia exercício, chama `refreshDayTotal` ou
  `refreshWorkoutTotals` na mesma mutation. Depois de publicar uma mudança
  nessas tabelas, rode `npx convex run --prod totals:backfill '{}'` e confira com
  `totals:check` e `totals:checkMembers`. Antes do backfill tudo continua
  certo, só mais lento.
- `convex/tests/cost.test.ts`: quantos documentos cada query lê num grupo com
  um ano de treinos, com limite: se uma mudança fizer o Ranking ou o Perfil
  voltar a crescer com o histórico, o teste falha.
- `src/screens/`: entrar, criar/entrar em grupo, treino do dia, registrar
  séries, ranking, montar treino (admin) e convidar.
- `src/lib/snapshot.ts`: último treino do dia guardado no celular, pra abrir sem sinal.
- `src/lib/outbox.ts`: fila offline. A série é gravada no celular na hora e
  enviada quando houver sinal; reenviar a mesma série não duplica nada.

## Limitações conhecidas

- Abrir o app do zero sem sinal mostra o treino de hoje como o celular viu da
  última vez (`src/lib/snapshot.ts`) e deixa registrar séries. O ranking da
  semana e geral, e a aba Montar, só carregam com conexão. Sem nenhuma visita
  no dia, aparece "Carregando" até o sinal voltar.
- Dá pra estar em vários grupos (troca na tela de convite), mas o ranking é por grupo: não há placar somando grupos.
- O "dia" do treino é a data do celular de cada um.
