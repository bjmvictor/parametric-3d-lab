// Textos da Ajuda em cada idioma (os itens aceitam HTML). Os outros idiomas ficam em locales/.
// usage: passos; after: parágrafos depois deles; keys: descrição de cada atalho de KEYS e, no fim, pares [gesto, descrição];
// print: dicas; about: parágrafos.
import { getLang } from './i18n.js';
import { EXTRA_LANGS } from './locales.js';

const KEYS = ['Ctrl+S', 'Ctrl+Shift+S', 'Ctrl+O', 'Ctrl+E', 'Ctrl+D', 'Delete', 'Ctrl+K / Ctrl+L', 'Ctrl+Z', 'Ctrl+Y / Ctrl+Shift+Z'];

const HELP = {
  pt: {
    usage: [
      'Escolha um <b>modelo</b> ou um <b>preset</b> no painel da direita.',
      'Ajuste os <b>parâmetros</b> no painel da esquerda: clique numa aba (Texto, Base, Furo, Cores…) para ver as opções dela. A visualização atualiza na hora.',
      'Na aba <b>Estilizar</b>, escolha as partes (uma ou mais) e, se quiser, um estilo para cada uma. Ela aplica texturas (cookie, bolinhas, listras ou um SVG seu em preto e branco) e deixa você <b>desenhar na própria peça</b> com pincel e borracha. Ela aparece no chaveiro de nome, nome com inicial, flor, pet tag e spinner.',
      'Para fazer <b>vários objetos</b> de uma vez, clique em <b>Adicionar</b>, acima dos parâmetros. Clique num cartão (ou no próprio objeto em 3D) para editar só aquele. Cada objeto pode ter um modelo diferente, e todos saem juntos na exportação.',
      'Ligue <b>Separar cores</b> para ver cada cor separada. Isso muda só a visualização, não o arquivo exportado.',
      'Campos alterados ficam <span class="hl">destacados</span>. Clique na seta de voltar ao lado para voltar só aquele campo ao padrão.',
      'Use o botão <b>2D</b> para ver a peça de cima com as medidas em mm.',
      'Clique em <b>Exportar</b> e escolha o formato. O <b>3MF</b> já separa as cores em peças; <b>Peças separadas</b> gera peças de encaixe, e você escolhe quais cores saem à parte.',
      'Use <b>Arquivo → Salvar</b> para guardar o projeto neste navegador, ou <b>Exportar projeto</b> para levá-lo a outro computador. O botão <b>Compartilhar</b> copia o link, envia o modelo para a comunidade ou compartilha o arquivo.',
    ],
    after: [
      'No seletor de fonte você pode adicionar fontes do <b>Google Fonts</b> ou enviar um arquivo seu (TTF, OTF ou WOFF).',
      'Ao <b>importar</b> ou <b>abrir</b> um projeto, os valores dele passam a ser o padrão dos campos.',
    ],
    keys: [
      'Salvar projeto',
      'Salvar como…',
      'Abrir projeto salvo',
      'Exportar 3MF',
      'Duplicar o objeto selecionado',
      'Remover o objeto selecionado (pede confirmação)',
      'Abrir os modelos da comunidade',
      'Desfazer a última mudança',
      'Refazer a mudança desfeita',
      ['Arrastar / roda do mouse', 'Girar / zoom na visualização (na vista 2D, arrastar move)'],
      ['Botão direito + arrastar', 'Mover a visualização'],
    ],
    print: [
      '<b>3MF multicor:</b> cada cor vira uma peça do mesmo objeto, já no seu filamento (Bambu Studio, OrcaSlicer, Anycubic Slicer Next, PrusaSlicer e Anycubic Slicer). No PrusaSlicer e no Anycubic Slicer clássico, responda <i>Sim</i> quando ele perguntar se as peças formam um único objeto.',
      '<b>Peças separadas:</b> imprima cada peça na sua cor e encaixe. Se ficar apertado, aumente a folga (0,1 a 0,2 mm costuma ser justo).',
      '<b>Uma cor só com troca de filamento:</b> use o estilo <i>Relevo</i> e pause na camada onde o texto começa (na altura da espessura da base).',
      '<b>Spinner:</b> imprima sem suportes. Se travar, aumente a "Folga do pino". Depois de imprimir, gire com firmeza para soltar o disco.',
      '<b>Argola:</b> uma parede de 2 mm ou mais deixa a argola resistente.',
      '<b>Clicker:</b> precisa de um switch MX por tecla. Com desenho em relevo, a tampa sai em pé e precisa de suportes por dentro; com altura 0, ou exportando em <i>Peças separadas</i>, ela sai virada e não precisa. Comece pelo preset <i>Teste de encaixe</i>. Se o switch ou a haste não entrar, aumente a folga; se ficar solto, diminua.',
      '<b>Capinha:</b> escolha o <i>Material</i> (TPU é o mais indicado; para PLA ou PETG há um preset) e imprima com o fundo na mesa e sem suportes. Imprima antes o preset <i>Teste de encaixe</i> e confira tamanho, câmeras e botões. Se ficar apertado, aumente a "Folga em volta do celular". <i>Botões em peças soltas</i> entram por dentro da capa, antes do celular. Em <i>Moldura + fundo trocável</i>, coloque o fundo na moldura por dentro e depois o celular. O <i>suporte</i> e a <i>cota de malha</i> saem montados: não use suportes na impressão e mexa as partes com cuidado para soltar.',
    ],
    about: [
      '<b>Parametric 3D Lab</b>: ferramentas gratuitas e de código aberto para criar objetos 3D paramétricos, direto no navegador. Não precisa de conta, e seus modelos não são enviados para nenhum servidor.',
      'Feito com Three.js, opentype.js, Clipper e manifold-3d. As fontes incluídas são do Google Fonts (licenças SIL OFL e Apache 2.0); as fontes extras do Google Fonts vêm da CDN do Fontsource.',
      '© 2026 Benjamin Victor. Software livre sob a licença <a href="https://github.com/bjmvictor/parametric-3d-lab/blob/master/LICENSE" target="_blank" rel="noopener">GPL-3.0</a> ou posterior, sem garantia. <a href="https://github.com/bjmvictor/parametric-3d-lab" target="_blank" rel="noopener">Ver o código-fonte</a>. Os objetos que você cria são seus.',
    ],
  },
  en: {
    usage: [
      'Pick a <b>model</b> or a <b>preset</b> in the right panel.',
      'Adjust the <b>parameters</b> in the left panel: click a tab (Text, Base, Hole, Colors…) to see its options. The preview updates instantly.',
      'In the <b>Style</b> tab, choose one or more parts and, if you like, a different style for each. It applies textures (cookie, dots, stripes or your own black and white SVG) and lets you <b>draw right on the part</b> with a brush and an eraser. It is available for the name keychain, name with initial, flower, pet tag and spinner.',
      'To make <b>several objects</b> at once, click <b>Add</b> above the parameters. Click a card (or the object itself in 3D) to edit only that one. Each object can use a different model, and they are all exported together.',
      'Turn on <b>Separate colors</b> to see each color separately. This only changes the preview, not the exported file.',
      'Changed fields are <span class="hl">highlighted</span>. Click the reset arrow next to one to restore just that field.',
      'Use the <b>2D</b> button to see the part from above with its dimensions in mm.',
      'Click <b>Export</b> and choose a format. <b>3MF</b> already splits colors into parts; <b>Separate parts</b> creates press-fit pieces, and you choose which colors are split off.',
      'Use <b>File → Save</b> to keep the project in this browser, or <b>Export project</b> to take it to another computer. The <b>Share</b> button copies a link, submits the model to the community or shares the file.',
    ],
    after: [
      'In the font picker you can add fonts from <b>Google Fonts</b> or upload your own file (TTF, OTF or WOFF).',
      'When you <b>import</b> or <b>open</b> a project, its values become the fields\' defaults.',
    ],
    keys: [
      'Save project',
      'Save as…',
      'Open saved project',
      'Export 3MF',
      'Duplicate the selected object',
      'Remove the selected object (asks first)',
      'Open the community models',
      'Undo the last change',
      'Redo the undone change',
      ['Drag / mouse wheel', 'Rotate / zoom the view (in 2D view, dragging pans)'],
      ['Right button + drag', 'Pan the view'],
    ],
    print: [
      '<b>Multicolor 3MF:</b> each color becomes a part of the same object, already on its filament (Bambu Studio, OrcaSlicer, Anycubic Slicer Next, PrusaSlicer and Anycubic Slicer). In PrusaSlicer and the classic Anycubic Slicer, answer <i>Yes</i> when asked whether the parts form a single object.',
      '<b>Separate parts:</b> print each piece in its color and press them together. If the fit is too tight, increase the clearance (0.1 to 0.2 mm is usually snug).',
      '<b>Single color with a filament swap:</b> use the <i>Raised</i> style and pause at the layer where the text starts (at the base thickness).',
      '<b>Spinner:</b> print without supports. If it sticks, increase the "Pin clearance". After printing, twist firmly to free the disc.',
      '<b>Ring:</b> a wall of 2 mm or more makes the ring sturdy.',
      '<b>Clicker:</b> you need one MX switch per key. With raised artwork, the cap prints upright and needs supports inside; with height 0, or exported as <i>Separate parts</i>, it comes out upside down and needs none. Start with the <i>Fit test</i> preset. If the switch or the stem does not go in, increase the clearance; if it is loose, reduce it.',
      '<b>Phone case:</b> choose the <i>Material</i> (TPU works best; there is a preset for PLA or PETG) and print with the back on the plate and no supports. Print the <i>Fit test</i> preset first and check size, cameras and buttons. If it is tight, increase the "Clearance around the phone". <i>Buttons as loose parts</i> go in from inside the case, before the phone. With <i>Frame + swappable back</i>, put the back into the frame from the inside, then the phone. The <i>stand</i> and the <i>chainmail</i> print already assembled: do not add supports, and wiggle the parts gently to free them.',
    ],
    about: [
      '<b>Parametric 3D Lab</b>: free, open-source tools to create parametric 3D objects right in the browser. No account needed, and your models are never sent to any server.',
      'Built with Three.js, opentype.js, Clipper and manifold-3d. Bundled fonts come from Google Fonts (SIL OFL and Apache 2.0 licenses); extra Google Fonts are loaded from the Fontsource CDN.',
      '© 2026 Benjamin Victor. Free software under the <a href="https://github.com/bjmvictor/parametric-3d-lab/blob/master/LICENSE" target="_blank" rel="noopener">GPL-3.0</a> license or later, with no warranty. <a href="https://github.com/bjmvictor/parametric-3d-lab" target="_blank" rel="noopener">View the source code</a>. The objects you create are yours.',
    ],
  },
  es: {
    usage: [
      'Elige un <b>modelo</b> o un <b>preset</b> en el panel derecho.',
      'Ajusta los <b>parámetros</b> en el panel izquierdo: haz clic en una pestaña (Texto, Base, Agujero, Colores…) para ver sus opciones. La vista se actualiza al instante.',
      'En la pestaña <b>Estilizar</b>, elige una o más partes y, si quieres, un estilo para cada una. Aplica texturas (galleta, puntos, rayas o un SVG tuyo en blanco y negro) y te deja <b>dibujar en la propia pieza</b> con pincel y borrador. Está en el llavero de nombre, nombre con inicial, flor, pet tag y spinner.',
      'Para hacer <b>varios objetos</b> a la vez, haz clic en <b>Añadir</b>, encima de los parámetros. Haz clic en una tarjeta (o en el propio objeto en 3D) para editar solo ese. Cada objeto puede usar un modelo distinto y todos se exportan juntos.',
      'Activa <b>Separar colores</b> para ver cada color por separado. Solo cambia la vista, no el archivo exportado.',
      'Los campos modificados quedan <span class="hl">resaltados</span>. Haz clic en la flecha de al lado para restaurar solo ese campo.',
      'Usa el botón <b>2D</b> para ver la pieza desde arriba con sus medidas en mm.',
      'Haz clic en <b>Exportar</b> y elige el formato. El <b>3MF</b> ya separa los colores en piezas; <b>Piezas separadas</b> genera piezas de encaje, y tú eliges qué colores salen aparte.',
      'Usa <b>Archivo → Guardar</b> para guardar el proyecto en este navegador, o <b>Exportar proyecto</b> para llevarlo a otro equipo. El botón <b>Compartir</b> copia el enlace, envía el modelo a la comunidad o comparte el archivo.',
    ],
    after: [
      'En el selector de fuente puedes añadir fuentes de <b>Google Fonts</b> o subir un archivo propio (TTF, OTF o WOFF).',
      'Al <b>importar</b> o <b>abrir</b> un proyecto, sus valores pasan a ser los valores predeterminados de los campos.',
    ],
    keys: [
      'Guardar proyecto',
      'Guardar como…',
      'Abrir proyecto guardado',
      'Exportar 3MF',
      'Duplicar el objeto seleccionado',
      'Quitar el objeto seleccionado (pide confirmación)',
      'Abrir los modelos de la comunidad',
      'Deshacer el último cambio',
      'Rehacer el cambio deshecho',
      ['Arrastrar / rueda del ratón', 'Girar / zoom en la vista (en la vista 2D, arrastrar mueve)'],
      ['Botón derecho + arrastrar', 'Mover la vista'],
    ],
    print: [
      '<b>3MF multicolor:</b> cada color se convierte en una pieza del mismo objeto, ya en su filamento (Bambu Studio, OrcaSlicer, Anycubic Slicer Next, PrusaSlicer y Anycubic Slicer). En PrusaSlicer y en el Anycubic Slicer clásico, responde <i>Sí</i> cuando pregunte si las piezas forman un único objeto.',
      '<b>Piezas separadas:</b> imprime cada pieza en su color y encájalas. Si queda apretado, aumenta la holgura (0,1 a 0,2 mm suele ser justo).',
      '<b>Un solo color con cambio de filamento:</b> usa el estilo <i>Relieve</i> y pausa en la capa donde empieza el texto (a la altura del grosor de la base).',
      '<b>Spinner:</b> imprime sin soportes. Si se traba, aumenta la "Holgura del pasador". Después de imprimir, gira con firmeza para soltar el disco.',
      '<b>Argolla:</b> una pared de 2 mm o más hace la argolla resistente.',
      '<b>Clicker:</b> necesitas un switch MX por tecla. Con dibujo en relieve, la tapa sale de pie y necesita soportes por dentro; con altura 0, o exportando en <i>Piezas separadas</i>, sale boca abajo y no los necesita. Empieza por el preset <i>Prueba de encaje</i>. Si el switch o el vástago no entra, aumenta la holgura; si queda suelto, redúcela.',
      '<b>Funda de móvil:</b> elige el <i>Material</i> (TPU es lo mejor; para PLA o PETG hay un preset) e imprime con el fondo sobre la cama y sin soportes. Imprime antes el preset <i>Prueba de encaje</i> y revisa tamaño, cámaras y botones. Si queda apretada, aumenta la "Holgura alrededor del móvil". Los <i>botones en piezas sueltas</i> entran por dentro de la funda, antes del móvil. Con <i>Marco + fondo intercambiable</i>, mete el fondo en el marco por dentro y después el móvil.',
    ],
    about: [
      '<b>Parametric 3D Lab</b>: herramientas gratuitas y de código abierto para crear objetos 3D paramétricos directamente en el navegador. No necesitas cuenta y tus modelos nunca se envían a ningún servidor.',
      'Hecho con Three.js, opentype.js, Clipper y manifold-3d. Las fuentes incluidas son de Google Fonts (licencias SIL OFL y Apache 2.0); las fuentes extra de Google Fonts se cargan desde la CDN de Fontsource.',
      '© 2026 Benjamin Victor. Software libre bajo la licencia <a href="https://github.com/bjmvictor/parametric-3d-lab/blob/master/LICENSE" target="_blank" rel="noopener">GPL-3.0</a> o posterior, sin garantía. <a href="https://github.com/bjmvictor/parametric-3d-lab" target="_blank" rel="noopener">Ver el código fuente</a>. Los objetos que creas son tuyos.',
    ],
  },
};

const items = (tag, v) => v.map((s) => `<${tag}>${s}</${tag}>`).join('');
const kbd = (s) => s.replace(/[^\s+/]+/g, '<kbd>$&</kbd>');
const row = (k, i) => (Array.isArray(k) ? k : [kbd(KEYS[i]), k]);

export function helpHTML(topic) {
  const o = HELP[getLang()] || EXTRA_LANGS[getLang()]?.help || HELP.en;
  switch (topic) {
    case 'usage': return `<ol>${items('li', o.usage)}</ol>${items('p', o.after)}`;
    case 'shortcuts': return `<table class="kbd-table">${items('tr', o.keys.map((k, i) => items('td', row(k, i))))}</table>`;
    case 'print': return `<ul>${items('li', o.print)}</ul>`;
    default: return items('p', o.about);
  }
}
