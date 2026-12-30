# Biblioteca da comunidade: desenho

Situação: a **etapa 1 (presets)** está implementada em `src/community/` e no repositório `parametric-3d-lab-models`. O que trata de **formas em SVG** ainda é proposta. Modelos OpenSCAD ficam para depois do protótipo (ver [Etapas](#etapas)).

## Objetivo

Qualquer pessoa pode propor uma ideia, mesmo sem programar. O mantenedor aprova tudo antes de publicar, e o app continua gratuito e sem servidor próprio.

## Visão geral

```
App: "Enviar meu modelo"
        │  abre um formulário do GitHub já preenchido
        ▼
Issue no repositório parametric-3d-lab-models
        │  o mantenedor analisa e põe a etiqueta "aprovado"
        ▼
Automação: monta a pasta, testa, gera a capa e abre um pull request
        │  o mantenedor aceita
        ▼
index.json publicado → a galeria do app mostra o modelo
```

A biblioteca fica em um **repositório separado**. Assim um modelo novo não republica o app, e é possível dar a ajudantes acesso só à biblioteca.

## Organização do repositório

```
models/
  gato-dorminhoco/
    info.json      dados do modelo
    preset.json    parâmetros            (tipo "preset")
    shape.svg      desenho               (tipo "shape")
    cover.png      capa, gerada pela automação
```

O `index.json` que o app lê não fica no repositório: é montado a cada publicação, junto com o site da biblioteca. Assim dois envios nunca entram em conflito.

O nome da pasta é o `id`: letras minúsculas sem acento, números e hífen, de 3 a 40 caracteres. Depois de publicado **não muda**, porque links apontam para ele.

## `info.json`

```json
{
  "schema": 1,
  "id": "gato-dorminhoco",
  "type": "shape",
  "name": { "pt": "Gato dorminhoco", "en": "Sleepy cat" },
  "description": { "pt": "Gato enrolado com o nome no corpo." },
  "category": "animais",
  "tags": ["gato", "pet"],
  "author": { "name": "Ana", "url": "https://github.com/ana" },
  "license": "CC-BY-4.0",
  "remixOf": null,
  "version": 1,
  "createdAt": "2027-01-10",
  "updatedAt": "2027-01-10",
  "minApp": "1.1.0",
  "shape": { "use": "base", "width": 45 }
}
```

| Campo | Obrigatório | Regra |
|---|---|---|
| `schema` | sim | Versão deste formato. Hoje, `1` |
| `id` | sim | Igual ao nome da pasta |
| `type` | sim | `preset` ou `shape` |
| `name` | sim | Ao menos um idioma (`pt`, `en`, `es`, `fr`, `de`, `zh`, `ja` ou `ko`), até 40 caracteres |
| `description` | sim | Ao menos um idioma, até 160 caracteres |
| `category` | sim | `nomes`, `animais`, `esportes`, `datas`, `escola`, `clickers`, `capinhas`, `casa` ou `outros` |
| `tags` | não | Até 6 |
| `author.name` | sim | Nome público ou apelido. **Nunca** e-mail ou telefone |
| `author.url` | não | Só `https://` |
| `license` | sim | `CC-BY-4.0` ou `CC-BY-NC-4.0` |
| `remixOf` | não | `id` do modelo de origem |
| `version` | sim | Começa em 1 e sobe a cada alteração aprovada |
| `createdAt`, `updatedAt` | sim | `AAAA-MM-DD` |
| `minApp` | sim | Menor versão do app que abre o modelo |
| `shape.use` | se `shape` | `base` (corpo da peça) ou `icon` |
| `shape.width` | se `shape` | Largura inicial em mm, de 5 a 150 |

## `preset.json`

```json
{ "model": "name", "params": { "text": "Bia", "font": "fredoka", "size": 14 } }
```

- O arquivo publicado guarda **todos** os parâmetros do modelo, não só os alterados. Se o padrão do app mudar, o preset continua igual.
- Só entram campos que existem no modelo e valores dentro dos limites do campo.
- Fontes: as incluídas no app ou do Google Fonts (`gf:…`). Fontes enviadas do computador não são aceitas.
- Ficam de fora na primeira versão: presets com imagem (Pintura com filamento) e links com vários objetos.

## `shape.svg`

O app usa apenas os **contornos preenchidos**, convertidos em geometria. O SVG original nunca é inserido na página.

- **Aceito:** `path`, `rect`, `circle`, `ellipse`, `polygon`, `g` e transformações.
- **Recusado:** scripts, eventos (`onclick` etc.), links externos, `image`, `foreignObject`, `style` com `url()` e entidades XML.
- **Texto** precisa ser convertido em curvas; **traço** sem preenchimento precisa virar forma.
- Até 200 KB e 5.000 pontos depois da conversão.
- Forma do tipo `base`: um corpo só, sem partes soltas.

A automação salva uma versão limpa, só com os contornos.

## Envio

### Pelo app (caminho principal)

1. A pessoa clica em **Enviar meu modelo**, na seção Comunidade.
2. Informa nome do modelo, categoria, autor e licença.
3. O app abre o formulário do GitHub preenchido, com o link e os dados da peça. No caso de SVG, a pessoa anexa o arquivo.
4. Ela marca as declarações e envia.

Declarações obrigatórias:

- [ ] Eu criei este modelo, ou tenho permissão para publicá-lo.
- [ ] Ele não usa marcas, escudos, logotipos nem personagens de terceiros.
- [ ] Aceito publicá-lo com a licença escolhida e com o meu nome de autor.

### Sem conta no GitHub (depois, se for preciso)

Um formulário externo com os mesmos campos. O mantenedor cria a issue com os dados públicos. O contato é opcional, serve só para responder sobre o envio e **não** vai para o repositório.

## Clickers da comunidade

Um clicker novo entra pela biblioteca de duas formas:

1. **Sem programar (preset):** no **Gerador de clickers**, a pessoa ajusta um modelo pronto ou escolhe **Clicker personalizado → Meu SVG** e envia um desenho em preto e branco (e outro, opcional, para a segunda cor). O contorno vira a base e a tampa, já com o encaixe do switch. Depois é só clicar em **Enviar meu modelo**: o desenho segue junto com os parâmetros, como contornos numéricos. Vale o fluxo normal desta página, com a categoria `clickers`.
2. **Programando (formato novo no app):** uma função em `STYLES` e as cores dela em `LOOKS`, em `src/models/clickerCustom.js`, enviadas por pull request no repositório do app. É o caminho para formatos com regras próprias, como o piano.

Quem envia só define contornos e cores. As medidas do switch, da haste e das folgas ficam em `src/core/clicker.js`, então um envio não consegue quebrar o encaixe, e uma correção ali vale para todos os clickers publicados.

A automação confere a quantidade de peças pelo valor `pieces` que o modelo devolve. Os testes usam a versão do app fixada em `ref`, nos workflows da biblioteca: clickers a partir da v1.4.0 e capinhas a partir da v1.5.0.

## Capinhas da comunidade

A pessoa monta a capa no **Gerador de capinhas** e clica em **Enviar meu modelo**, com a categoria `capinhas`. O padrão pode ser um SVG próprio, que segue como contornos numéricos. Botões soltos, fundo trocável, suporte e cota de malha contam como peças previstas.

A automação recusa capas com a logo da Apple desenhada (vazada, em outra cor, gravada ou em relevo), por ser marca de terceiros. O furo redondo, que só deixa à mostra a logo do aparelho, é aceito. Aparelho novo ou medida corrigida não entra por preset: vai em `src/core/phones.js`, por pull request no repositório do app.

## Regras de aceitação

### Verificadas pela automação

| Verificação | Critério |
|---|---|
| Arquivos | `info.json` válido, `id` livre, tamanhos dentro do limite |
| Malha | Fechada, sem arestas abertas |
| Peça única | Sem partes soltas, além das que o modelo prevê (o spinner tem moldura e disco; os clickers, base e tampas; as capinhas, botões soltos, suporte e elos) |
| Textos de teste | Gera malha fechada com `Ana`, `Maximiliano`, `João Ç` e texto vazio; partes soltas nesses textos viram aviso no pull request |
| Tamanho | Até 250 mm em cada eixo |
| Valores | Todos dentro dos limites dos campos do app (a parede da argola, por exemplo, tem mínimo de 1 mm) |
| Tempo | Gera em até 10 s |

### Verificadas pelo mantenedor

- [ ] O desenho está bom na visão 3D, com nome curto e com nome longo.
- [ ] Parece imprimível sem suportes, ou a descrição avisa que precisa deles.
- [ ] Não há marca, personagem ou cópia evidente (buscar a imagem em caso de dúvida).
- [ ] Não há conteúdo ofensivo, sexual, de ódio, nem arma.
- [ ] Não é quase igual a um modelo que já existe.
- [ ] Nome e descrição estão claros.

### Etiquetas

`novo` → `precisa de ajustes`, `aprovado` ou `recusado`. Todo envio recebe resposta em até 7 dias, e toda recusa leva um motivo curto. Envio em `precisa de ajustes` sem resposta por 30 dias é fechado e pode ser reaberto.

## Segurança da automação

O texto de uma issue é escrito por desconhecidos, então:

- a automação só roda com a etiqueta `aprovado`, que só quem tem permissão no repositório pode aplicar;
- o conteúdo é lido como dado por um script, e nunca colado em um comando;
- os testes rodam sem segredos e só com permissão de leitura; a etapa que abre o pull request é separada;
- a automação usa uma versão fixa do app, e não o código do pull request;
- a edição da issue **depois** da aprovação não vale: a automação registra o conteúdo que foi aprovado, e o pull request mostra o resultado final antes de publicar.

O app também valida tudo ao abrir um modelo, sem confiar que a biblioteca está correta.

## Na galeria do app

- Seção **Comunidade** com capa, nome, autor, busca e filtro por categoria.
- O app baixa só o `index.json`. Os arquivos do modelo vêm quando a pessoa o abre.
- Autor e licença sempre visíveis. Em `CC-BY-NC-4.0`, aviso "não pode ser vendido".
- Se a biblioteca estiver fora do ar, o resto do app funciona normalmente.
- **Denunciar um modelo** abre um formulário próprio no GitHub.

## Licenças

- **App:** GPL-3.0 ou posterior.
- **Modelos:** cada um com a sua, escolhida pelo autor.

| Licença | Usar e modificar | Vender a peça | Crédito |
|---|---|---|---|
| CC BY 4.0 | sim | sim | obrigatório |
| CC BY-NC 4.0 | sim | não | obrigatório |

Remix de um modelo `CC-BY-NC-4.0` continua `CC-BY-NC-4.0`.

## Alterações e remoção

- **Corrigir:** o autor envia de novo e informa o `id`. A `version` sobe.
- **Retirar a pedido do autor:** o modelo sai da galeria. A licença Creative Commons já concedida a quem baixou não é cancelada.
- **Direito autoral:** o modelo sai da galeria assim que a reclamação parecer plausível, e a análise vem depois. O arquivo continua no histórico do Git; se for preciso apagá-lo de lá, o histórico é reescrito.

## Etapas

1. **Presets:** repositório, formulário, validação, galeria e botão de envio.
2. **SVG:** importação no app para uso pessoal; depois, envio para a biblioteca.
3. **Protótipo OpenSCAD**, fora da `master`: medir tamanho do download, tempo e qualidade com um modelo.
4. **Se o protótipo for bom:** tipo `scad`, "Testar meu modelo" e texto pronto para criar com IA.

A etapa 1 está pronta quando alguém de fora enviar um preset e ele aparecer na galeria sem edição manual de arquivos.

## Decisões

- **Formulário externo:** fica para depois, e só se faltarem envios. A etapa 1 usa apenas o GitHub.
- **Lugar na interface:** seção "Comunidade" própria, separada dos presets do app.
- **Prazo:** resposta em até 7 dias.
