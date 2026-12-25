// Textos da Ajuda (HTML) em cada idioma.
import { getLang } from './i18n.js';

const HELP = {
  pt: {
    usage: `
      <ol>
        <li>Escolha um <b>modelo</b> ou um <b>preset</b> no painel da direita.</li>
        <li>Ajuste os <b>parâmetros</b> no painel da esquerda: clique numa aba (Texto, Base, Furo, Cores…) para ver as opções dela. A visualização atualiza na hora.</li>
        <li>Para fazer <b>vários objetos</b> de uma vez, clique em <b>Adicionar</b>, acima dos parâmetros. Clique num cartão (ou no próprio objeto em 3D) para editar só aquele. Cada objeto pode ter um modelo diferente, e todos saem juntos na exportação.</li>
        <li>Ligue <b>Explodir cores</b> para ver cada cor separada. Isso muda só a visualização, não o arquivo exportado.</li>
        <li>Campos alterados ficam <span class="hl">destacados</span>. Clique na seta de voltar ao lado para voltar só aquele campo ao padrão.</li>
        <li>Use o botão <b>2D</b> para ver a peça de cima com as medidas em mm.</li>
        <li>Clique em <b>Exportar</b> e escolha o formato. O <b>3MF</b> já separa as cores em peças; <b>Peças separadas</b> gera peças de encaixe, e você escolhe quais cores saem à parte.</li>
        <li>Use <b>Arquivo → Salvar</b> para guardar o projeto neste navegador, ou <b>Exportar projeto</b> para levá-lo a outro computador.</li>
      </ol>
      <p>No seletor de fonte você pode adicionar fontes do <b>Google Fonts</b> ou enviar um arquivo seu (TTF, OTF ou WOFF).</p>
      <p>Ao <b>importar</b> ou <b>abrir</b> um projeto, os valores dele passam a ser o padrão dos campos.</p>`,
    shortcuts: `
      <table class="kbd-table">
        <tr><td><kbd>Ctrl</kbd>+<kbd>S</kbd></td><td>Salvar projeto</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd></td><td>Salvar como…</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>O</kbd></td><td>Abrir projeto salvo</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>E</kbd></td><td>Exportar 3MF</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>D</kbd></td><td>Duplicar o objeto selecionado</td></tr>
        <tr><td><kbd>Delete</kbd></td><td>Remover o objeto selecionado (pede confirmação)</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>K</kbd> / <kbd>Ctrl</kbd>+<kbd>L</kbd></td><td>Abrir os modelos da comunidade</td></tr>
        <tr><td>Arrastar / roda do mouse</td><td>Girar / zoom na visualização (na vista 2D, arrastar move)</td></tr>
        <tr><td>Botão direito + arrastar</td><td>Mover a visualização</td></tr>
      </table>`,
    print: `
      <ul>
        <li><b>3MF multicor:</b> cada cor vira uma peça do mesmo objeto, já no seu filamento (Bambu Studio, OrcaSlicer, Anycubic Slicer Next, PrusaSlicer e Anycubic Slicer). No PrusaSlicer e no Anycubic Slicer clássico, responda <i>Sim</i> quando ele perguntar se as peças formam um único objeto.</li>
        <li><b>Peças separadas:</b> imprima cada peça na sua cor e encaixe. Se ficar apertado, aumente a folga (0,1 a 0,2 mm costuma ser justo).</li>
        <li><b>Uma cor só com troca de filamento:</b> use o estilo <i>Relevo</i> e pause na camada onde o texto começa (na altura da espessura da base).</li>
        <li><b>Spinner:</b> imprima sem suportes. Se travar, aumente a "Folga do pino". Depois de imprimir, gire com firmeza para soltar o disco.</li>
        <li><b>Argola:</b> uma parede de 2 mm ou mais deixa a argola resistente.</li>
      </ul>`,
    about: `
      <p><b>Parametric 3D Lab</b>: ferramentas gratuitas e de código aberto para criar objetos 3D paramétricos, direto no navegador. Não precisa de conta, e seus modelos não são enviados para nenhum servidor.</p>
      <p>Feito com Three.js, opentype.js, Clipper e manifold-3d. As fontes incluídas são do Google Fonts (licenças SIL OFL e Apache 2.0); as fontes extras do Google Fonts vêm da CDN do Fontsource.</p>
      <p>© 2026 Benjamin Victor. Software livre sob a licença <a href="https://github.com/bjmvictor/parametric-3d-lab/blob/master/LICENSE" target="_blank" rel="noopener">GPL-3.0</a> ou posterior, sem garantia. <a href="https://github.com/bjmvictor/parametric-3d-lab" target="_blank" rel="noopener">Ver o código-fonte</a>. Os objetos que você cria são seus.</p>`,
  },
  en: {
    usage: `
      <ol>
        <li>Pick a <b>model</b> or a <b>preset</b> in the right panel.</li>
        <li>Adjust the <b>parameters</b> in the left panel: click a tab (Text, Base, Hole, Colors…) to see its options. The preview updates instantly.</li>
        <li>To make <b>several objects</b> at once, click <b>Add</b> above the parameters. Click a card (or the object itself in 3D) to edit only that one. Each object can use a different model, and they are all exported together.</li>
        <li>Turn on <b>Explode colors</b> to see each color separately. This only changes the preview, not the exported file.</li>
        <li>Changed fields are <span class="hl">highlighted</span>. Click the reset arrow next to one to restore just that field.</li>
        <li>Use the <b>2D</b> button to see the part from above with its dimensions in mm.</li>
        <li>Click <b>Export</b> and choose a format. <b>3MF</b> already splits colors into parts; <b>Separate parts</b> creates press-fit pieces, and you choose which colors are split off.</li>
        <li>Use <b>File → Save</b> to keep the project in this browser, or <b>Export project</b> to take it to another computer.</li>
      </ol>
      <p>In the font picker you can add fonts from <b>Google Fonts</b> or upload your own file (TTF, OTF or WOFF).</p>
      <p>When you <b>import</b> or <b>open</b> a project, its values become the fields' defaults.</p>`,
    shortcuts: `
      <table class="kbd-table">
        <tr><td><kbd>Ctrl</kbd>+<kbd>S</kbd></td><td>Save project</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd></td><td>Save as…</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>O</kbd></td><td>Open saved project</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>E</kbd></td><td>Export 3MF</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>D</kbd></td><td>Duplicate the selected object</td></tr>
        <tr><td><kbd>Delete</kbd></td><td>Remove the selected object (asks first)</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>K</kbd> / <kbd>Ctrl</kbd>+<kbd>L</kbd></td><td>Open the community models</td></tr>
        <tr><td>Drag / mouse wheel</td><td>Rotate / zoom the view (in 2D view, dragging pans)</td></tr>
        <tr><td>Right button + drag</td><td>Pan the view</td></tr>
      </table>`,
    print: `
      <ul>
        <li><b>Multicolor 3MF:</b> each color becomes a part of the same object, already on its filament (Bambu Studio, OrcaSlicer, Anycubic Slicer Next, PrusaSlicer and Anycubic Slicer). In PrusaSlicer and the classic Anycubic Slicer, answer <i>Yes</i> when asked whether the parts form a single object.</li>
        <li><b>Separate parts:</b> print each piece in its color and press them together. If the fit is too tight, increase the clearance (0.1 to 0.2 mm is usually snug).</li>
        <li><b>Single color with a filament swap:</b> use the <i>Raised</i> style and pause at the layer where the text starts (at the base thickness).</li>
        <li><b>Spinner:</b> print without supports. If it sticks, increase the "Pin clearance". After printing, twist firmly to free the disc.</li>
        <li><b>Ring:</b> a wall of 2 mm or more makes the ring sturdy.</li>
      </ul>`,
    about: `
      <p><b>Parametric 3D Lab</b>: free, open-source tools to create parametric 3D objects right in the browser. No account needed, and your models are never sent to any server.</p>
      <p>Built with Three.js, opentype.js, Clipper and manifold-3d. Bundled fonts come from Google Fonts (SIL OFL and Apache 2.0 licenses); extra Google Fonts are loaded from the Fontsource CDN.</p>
      <p>© 2026 Benjamin Victor. Free software under the <a href="https://github.com/bjmvictor/parametric-3d-lab/blob/master/LICENSE" target="_blank" rel="noopener">GPL-3.0</a> license or later, with no warranty. <a href="https://github.com/bjmvictor/parametric-3d-lab" target="_blank" rel="noopener">View the source code</a>. The objects you create are yours.</p>`,
  },
  es: {
    usage: `
      <ol>
        <li>Elige un <b>modelo</b> o un <b>preset</b> en el panel derecho.</li>
        <li>Ajusta los <b>parámetros</b> en el panel izquierdo: haz clic en una pestaña (Texto, Base, Agujero, Colores…) para ver sus opciones. La vista se actualiza al instante.</li>
        <li>Para hacer <b>varios objetos</b> a la vez, haz clic en <b>Añadir</b>, encima de los parámetros. Haz clic en una tarjeta (o en el propio objeto en 3D) para editar solo ese. Cada objeto puede usar un modelo distinto y todos se exportan juntos.</li>
        <li>Activa <b>Separar colores</b> para ver cada color por separado. Solo cambia la vista, no el archivo exportado.</li>
        <li>Los campos modificados quedan <span class="hl">resaltados</span>. Haz clic en la flecha de al lado para restaurar solo ese campo.</li>
        <li>Usa el botón <b>2D</b> para ver la pieza desde arriba con sus medidas en mm.</li>
        <li>Haz clic en <b>Exportar</b> y elige el formato. El <b>3MF</b> ya separa los colores en piezas; <b>Piezas separadas</b> genera piezas de encaje, y tú eliges qué colores salen aparte.</li>
        <li>Usa <b>Archivo → Guardar</b> para guardar el proyecto en este navegador, o <b>Exportar proyecto</b> para llevarlo a otro equipo.</li>
      </ol>
      <p>En el selector de fuente puedes añadir fuentes de <b>Google Fonts</b> o subir un archivo propio (TTF, OTF o WOFF).</p>
      <p>Al <b>importar</b> o <b>abrir</b> un proyecto, sus valores pasan a ser los valores predeterminados de los campos.</p>`,
    shortcuts: `
      <table class="kbd-table">
        <tr><td><kbd>Ctrl</kbd>+<kbd>S</kbd></td><td>Guardar proyecto</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd></td><td>Guardar como…</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>O</kbd></td><td>Abrir proyecto guardado</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>E</kbd></td><td>Exportar 3MF</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>D</kbd></td><td>Duplicar el objeto seleccionado</td></tr>
        <tr><td><kbd>Delete</kbd></td><td>Quitar el objeto seleccionado (pide confirmación)</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>K</kbd> / <kbd>Ctrl</kbd>+<kbd>L</kbd></td><td>Abrir los modelos de la comunidad</td></tr>
        <tr><td>Arrastrar / rueda del ratón</td><td>Girar / zoom en la vista (en la vista 2D, arrastrar mueve)</td></tr>
        <tr><td>Botón derecho + arrastrar</td><td>Mover la vista</td></tr>
      </table>`,
    print: `
      <ul>
        <li><b>3MF multicolor:</b> cada color se convierte en una pieza del mismo objeto, ya en su filamento (Bambu Studio, OrcaSlicer, Anycubic Slicer Next, PrusaSlicer y Anycubic Slicer). En PrusaSlicer y en el Anycubic Slicer clásico, responde <i>Sí</i> cuando pregunte si las piezas forman un único objeto.</li>
        <li><b>Piezas separadas:</b> imprime cada pieza en su color y encájalas. Si queda apretado, aumenta la holgura (0,1 a 0,2 mm suele ser justo).</li>
        <li><b>Un solo color con cambio de filamento:</b> usa el estilo <i>Relieve</i> y pausa en la capa donde empieza el texto (a la altura del grosor de la base).</li>
        <li><b>Spinner:</b> imprime sin soportes. Si se traba, aumenta la "Holgura del pasador". Después de imprimir, gira con firmeza para soltar el disco.</li>
        <li><b>Argolla:</b> una pared de 2 mm o más hace la argolla resistente.</li>
      </ul>`,
    about: `
      <p><b>Parametric 3D Lab</b>: herramientas gratuitas y de código abierto para crear objetos 3D paramétricos directamente en el navegador. No necesitas cuenta y tus modelos nunca se envían a ningún servidor.</p>
      <p>Hecho con Three.js, opentype.js, Clipper y manifold-3d. Las fuentes incluidas son de Google Fonts (licencias SIL OFL y Apache 2.0); las fuentes extra de Google Fonts se cargan desde la CDN de Fontsource.</p>
      <p>© 2026 Benjamin Victor. Software libre bajo la licencia <a href="https://github.com/bjmvictor/parametric-3d-lab/blob/master/LICENSE" target="_blank" rel="noopener">GPL-3.0</a> o posterior, sin garantía. <a href="https://github.com/bjmvictor/parametric-3d-lab" target="_blank" rel="noopener">Ver el código fuente</a>. Los objetos que creas son tuyos.</p>`,
  },
};

export const helpHTML = (topic) => (HELP[getLang()] || HELP.pt)[topic];
