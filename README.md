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
- `convex/groups.ts`, `workouts.ts`, `sets.ts`: funções do backend e permissões
  (só o admin monta treino; cada um só grava as próprias séries).
- `src/screens/`: telas. Prontas: entrar, criar/entrar em grupo e treino do
  dia com placar ao vivo (somente leitura).

## Falta fazer

- Tela de registrar séries, ranking completo e tela do admin de montar treino
  (o backend dessas três já existe).
- Fila offline para salvar séries sem sinal.
- Tela de convidar amigos.
