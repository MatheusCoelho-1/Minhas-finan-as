# Minhas Finanças V4 — Investimentos

## Novidades

- Novo tipo de lançamento: **Investimento / Aporte**
- Categorias: CDB, LCI, LCA, Tesouro Direto IPCA+ e Tesouro Direto Selic
- A parte investida da barra de entradas aparece em **azul**
- Nova aba inferior **Investimentos**
- Gráfico de pizza da carteira
- Valores por categoria
- Atualização manual de valores brutos
- Rendimento calculado por:
  `bruto atual - (bruto anterior + aportes desde a última atualização)`
- Histórico de rendimento mensal
- Sincronização Supabase dos dados de investimento
- Backup JSON inclui a carteira

## Atualizando uma V3 que já funciona

Este pacote **não contém** o seu `js/supabase-config.js` configurado.
Isso é proposital: ao enviar a V4 ao mesmo repositório, o arquivo configurado que já está no GitHub continuará intacto.

### Ordem correta

1. No Supabase SQL Editor execute `supabase-v4-migration.sql`.
2. Envie o conteúdo deste pacote ao mesmo repositório GitHub.
3. Não apague `js/supabase-config.js` do repositório.
4. Aguarde o GitHub Pages republicar.
5. Force uma atualização do app uma vez.

## Primeira atualização de investimentos

Como você já investe, vá em **Investimentos → Carteira** e informe o valor bruto atual de cada categoria.
A primeira medição vira a base e, por definição, ainda não gera rendimento.

Depois, cadastre os novos aportes normalmente em **Lançamentos**. Na próxima atualização da carteira, o rendimento será calculado automaticamente.

Exemplo:

- bruto anterior: R$ 10.000
- novos aportes: R$ 1.000
- bruto atual: R$ 11.250
- rendimento: R$ 250
