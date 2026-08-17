# Minhas Finanças V2

Aplicativo financeiro pessoal PWA, local-first e sem servidor.

## Estrutura

- `index.html` — interface principal
- `css/style.css` — visual responsivo
- `js/storage.js` — banco local IndexedDB e migração da V1
- `js/charts.js` — gráficos sem bibliotecas externas
- `js/backup.js` — exportação e importação JSON
- `js/app.js` — lógica principal
- `manifest.json` — instalação PWA
- `service-worker.js` — cache e funcionamento offline
- `icons/` — ícones do aplicativo

## Dados

Os dados financeiros **não são gravados no GitHub**.
Eles ficam no IndexedDB do navegador do aparelho.

Use **Ajustes → Exportar backup** periodicamente.

## GitHub Pages

Publique a raiz do repositório (`main` / `(root)`) em:
Settings → Pages → Deploy from a branch.
