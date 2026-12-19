# Ultimate3DMaker

Gerador gratuito de objetos 3D paramétricos que roda direto no navegador. Você personaliza chaveiros e outros itens e exporta em **3MF (multicor)**, **STL** ou **OBJ**. Não tem servidor nem conta, e nada é cobrado.

## Modelos disponíveis

| Modelo | Destaques |
|---|---|
| Chaveiro de nome | 7 formatos de base (Bolha, Contorno, Tag, Insígnia, Coração, Onda, Círculo), 12 ícones, texto em relevo, gravado ou nivelado |
| Nome com inicial | Letra grande com o nome por cima, em 3 cores |
| Pet tag | Osso, círculo, coração, hexágono e escudo, com nome e telefone |
| Spinner | Disco que gira dentro da moldura, impresso já montado (*print-in-place*) |
| Tag de bagagem | Etiqueta com fenda para alça e várias linhas de texto |
| Pintura com filamento | Estilo HueForge / Chroma Canvas. Cada pixel recebe a altura cuja cor prevista (filamentos translúcidos empilhados, pelo TD) mais se aproxima da cor original. A ordem e as camadas de troca são otimizadas automaticamente. Até 3 regiões de cor com pilhas próprias (AMS), biblioteca de filamentos, sugestão de cores, recorte/zoom, cantos arredondados e furo. Mostra a comparação 2D do original com o resultado previsto, a fidelidade (ΔE) e as instruções de troca em TXT |

## Recursos da interface

- **Cabeçalho:** os menus Arquivo, Ferramentas e Ajuda, o nome do projeto (clique para renomear) e o status de salvamento.
- **Painel esquerdo:** os parâmetros do modelo. Campos alterados ficam em laranja, com uma seta ↺ que volta só aquele campo ao padrão.
- **Painel direito:** os modelos e presets da ferramenta atual.
- **Projetos:** salve no navegador (Ctrl+S) e abra depois (Ctrl+O). Para levar a outro computador, use Exportar e Importar no formato `.u3dm.json`. Ao importar ou abrir um projeto, os valores dele passam a ser o padrão dos campos.
- **Exportar:** 3MF multicor, STL, OBJ ou PNG. No 3MF, cada cor vai como uma peça com o filamento já atribuído (`Metadata/model_settings.config`, lido pelo Bambu Studio e pelo OrcaSlicer). As cores dos filamentos ainda precisam ser ajustadas no fatiador, e o app mostra qual cor vai em cada filamento.

## Como rodar

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # gera a pasta dist/ (hospedagem estática: GitHub Pages, Netlify...)
node tools/smoke-test.mjs   # gera todos os modelos e confere se as malhas estão fechadas
```

## Arquitetura

```
src/
  core/geom2d.js     operações 2D (Clipper): união, diferença, offset, formas
  core/fonts.js      fontes TTF → regiões 2D (opentype.js)
  core/icons.js      ícones procedurais
  core/mesh.js       extrusão e booleanas 3D (manifold-3d): malhas sempre fechadas
  core/features.js   peças reutilizáveis: bases, argola/furo, estilos de texto, schemas
  models/*.js        um arquivo por modelo
  tools/index.js     ferramentas (grupos de modelos + presets) exibidas no menu
  project.js         salvar, abrir, exportar e importar projetos
  export/            STL, 3MF e OBJ
  ui.js              painel lateral gerado a partir do schema
  viewer.js          visualização 3D (Three.js)
```

### Adicionando um novo modelo

1. Crie `src/models/meuItem.js` exportando:
   ```js
   export default {
     id: 'meu-item', name: 'Meu item', emoji: '⭐', description: '...',
     groups: [{ title: 'Medidas', fields: [
       { key: 'largura', label: 'Largura', type: 'range', min: 10, max: 100, step: 1, unit: 'mm', default: 40 },
       { key: 'colorBase', label: 'Base', type: 'color', default: '#ffffff' },
     ] }],
     filename: (p) => 'meu_item',
     async build(p) {
       const geometry = await layered([{ region: circle(0, 0, p.largura / 2), z0: 0, z1: 3 }]);
       return [{ name: 'Base', colorKey: 'colorBase', color: p.colorBase, geometry }];
     },
   };
   ```
2. Registre-o em `src/models/index.js` e adicione-o a uma ferramenta em `src/tools/index.js`. Ali também ficam os presets (`{ id, name, model, params }`). Uma ferramenta nova é só mais uma entrada em `TOOLS`; tire o `soon: true` para ativá-la.

Os tipos de campo disponíveis são `text`, `textarea`, `range`, `toggle`, `segmented`, `chips`, `icon`, `font` e `color`. Para esconder um campo conforme outro valor, use `show: (p) => ...`.

Para formas que não são extrusões (como os pinos do spinner), use `getManifold()` e as primitivas do manifold-3d (`cylinder`, `sphere`, `revolve`, booleanas).

## Licenças

As fontes em `public/fonts/` vêm do Google Fonts (via Fontsource) e usam a licença SIL Open Font License 1.1.
