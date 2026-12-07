# Acadimia

PWA de disputa de treino entre amigos. O admin monta o treino do dia, todo
mundo executa, e o ranking é por volume: carga × repetições, somando todas as
séries de todos os exercícios.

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

MIT. Veja [LICENSE](LICENSE).
