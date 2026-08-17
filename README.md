# Minhas Finanças V3 — Sincronização gratuita

Arquitetura:

- GitHub Pages: interface/PWA
- IndexedDB: banco local/offline em cada aparelho
- Supabase: login + banco online para sincronização
- RLS: cada usuário só acessa as próprias movimentações

## Configuração

1. Crie um projeto no Supabase.
2. Execute `supabase-setup.sql` no SQL Editor.
3. Copie o Project URL e a Publishable key.
4. Cole os dois valores em `js/supabase-config.js`.
5. Envie os arquivos ao GitHub.
6. Abra o aplicativo em Ajustes → Sincronização.
7. Crie uma conta ou entre com a mesma conta em todos os aparelhos.

## Segurança

É correto colocar a Publishable key no frontend com RLS habilitado.
NUNCA coloque Secret key ou service_role key no GitHub ou no navegador.

## Sincronização

O app continua local-first:
- sem internet: grava no IndexedDB;
- com internet + login: sincroniza automaticamente;
- conflitos: vence a alteração com `updatedAt` mais recente;
- exclusões usam tombstones para não reaparecerem em outro dispositivo.
