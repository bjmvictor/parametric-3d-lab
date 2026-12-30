import { buildCase, layout, drawing, isSwap, isBare, isChain, hasStand, canMagnet, canLogo, tuned, looseKeys, keyWall, TEST_WALL } from '../core/phoneCase.js';
import { STAND_BACK } from '../core/caseExtras.js';
import { BRANDS, PHONES, phoneOf, cameraRegions } from '../core/phones.js';
import { PATTERN_OPTIONS, FADE_OPTIONS, isLined, isSeeded, isPainted, patternDefaults, patternRegion, svgPath } from '../core/patterns.js';
import { WALL_OPTIONS } from '../core/skin.js';
import { ICON_OPTIONS } from '../core/icons.js';
import { textFields } from '../core/features.js';
import { rect, bbox, union, intersection, difference, isEmpty } from '../core/geom2d.js';
import { t, num } from '../i18n.js';
import { fileSafe } from './common.js';

const mm = (key, label, min, max, step, value, show) => ({ key, label, type: 'range', min, max, step, unit: 'mm', default: value, ...(show && { show }) });
const custom = (p) => p.brand === 'custom', test = (p) => p.make === 'test';
const drawn = (p) => p.pattern !== 'none', plain = (p) => drawn(p) && p.pattern !== 'chain', cells = (p) => drawn(p) && p.pattern !== 'file' && !isLined(p.pattern);
const guarded = (p) => p.camGuard !== 'none';
const framed = (p) => ['frame', 'contour'].includes(p.camGuard);
/** Relevo para fora do fundo, numa capa inteira, deixa a peça sem apoio na mesa. */
const lifted = (p) => !isSwap(p) && !test(p) && ((guarded(p) && p.guardH > 0) || (plain(p) && p.patMode === 'raised') || (p.text.trim() && p.textMode === 'raised') || (canLogo(p) && p.logo === 'raised'));

/** Folga em volta do celular: o TPU cede e pode ser justo; material duro precisa de um pouco mais. */
const GAP = { tpu: 0.15, rigid: 0.2 };

const SOURCE = {
  official: 'Medidas oficiais do fabricante. Mesmo assim, imprima antes o teste de encaixe: a folga certa muda de uma impressora para outra.',
  photo: 'Medidas estimadas por fotos, com erro de até 1 mm. Imprima antes o teste de encaixe e corrija o que precisar em "Ajuste fino".',
  custom: 'Meça com um paquímetro, olhando o celular por trás. Imprima antes o teste de encaixe.',
};

/** Miniatura do padrão: um quadrado de 40 mm, com o tamanho que cai bem nele. */
function tile(id, p) {
  const d = patternDefaults(id), area = rect(-20, -20, 20, 20), mine = id === p.pattern;
  const r = patternRegion(area, { id, size: mine ? p.patSize : d.size, gap: mine ? p.patGap : d.gap, rot: mine ? p.patRot : 0, x: 0, y: 0, seed: p.patSeed, icon: p.patIcon, fade: 'none',
    round: mine ? p.patRound : 0, cut: p.patMode === 'cut', file: p.patFile, fileW: p.patW, repeat: true });
  return `<svg viewBox="-20 -20 40 40" preserveAspectRatio="xMidYMid slice"><path fill-rule="evenodd" d="${svgPath(r)}"/></svg>`;
}

/** Desenho da capa inteira, vista por trás, com o padrão aplicado. */
function scene(id, p) {
  const q = { ...p, pattern: id, ...(id === p.pattern ? {} : sized(id)) }, L = layout({ ...q, make: 'one' }), b = bbox(L.outer);
  const path = (r, fill) => `<path fill-rule="evenodd" fill="${fill}" d="${svgPath(r)}"/>`;
  const art = tuned({ ...q, make: 'one' }).pattern === 'none' ? [] : drawing(q, L, [], id), chain = id === 'chain', ink = chain ? q.colorFrame : q.patMode === 'cut' ? '#8d97a8' : q.patMode === 'color' ? q.colorPattern : 'rgba(128,128,128,.55)';
  return `<svg viewBox="${b.x0 - 1} ${-b.y1 - 1} ${b.w + 2} ${b.h + 2}">${path(L.bare ? intersection(L.outer, L.bare.shape) : L.outer, q.colorFrame)}${(q.backColor || isSwap(p)) && !L.bare ? path(L.face, q.colorBack) : ''}${chain ? path(L.room, '#8d97a8') : ''}${path(art, ink)}${L.stand ? path(L.stand.window, '#8d97a8') + path(difference(L.stand.window, rect(-3, -500, 3, 500)), q.colorStand) : ''}${isEmpty(L.logo) ? '' : path(L.logo, ['cut', 'hole'].includes(q.logo) ? '#8d97a8' : q.colorLogo)}${path(L.guard, q.colorGuard)}${path(L.holes, '#8d97a8')}${path(union(...L.cams.holes), '#1b1b1f')}</svg>`;
}
const sized = (id) => { const d = patternDefaults(id); return d.size ? { patSize: d.size, patGap: d.gap, ...(isPainted(id) && { patMode: 'color' }) } : {}; };

export default {
  id: 'phone-case',
  name: 'Capinha de celular',
  icon: 'smartphone',
  category: 'capinhas',
  separable: false,
  // o preset muda o visual, não o aparelho nem os ajustes de encaixe dele
  keep: ['brand', 'phone', 'cH', 'cW', 'cT', 'cR', 'cCamX', 'cCamY', 'cCamW', 'cCamH', 'cCamR', 'cBump', 'cSide', 'cVol', 'cVolL', 'cPow', 'cPowL', 'showPhone', 'material', 'gap', 'keyGap', 'keyRise', 'swapGap', 'dH', 'dW', 'dT', 'camX', 'camY', 'magY', 'logoY'],
  description: 'Capa sob medida para Galaxy, iPhone, Xiaomi, Motorola e Pixel, com padrões no fundo, protetor de câmera e fundo trocável.',
  groups: [
    {
      title: 'Celular',
      icon: 'smartphone',
      fields: [
        { key: 'brand', label: 'Marca', type: 'chips', options: BRANDS, default: 'samsung' },
        { key: 'phone', label: 'Aparelho', type: 'chips', default: 'galaxy-s25', show: (p) => !custom(p),
          options: PHONES.map((x) => ({ value: x.id, label: x.name, show: (p) => custom(p) || p.brand === x.brand })) },
        { key: 'sourceNote', type: 'note', text: (p) => {
          const ph = phoneOf(p);
          return `${custom(p) ? '' : `${num(ph.h)} × ${num(ph.w)} × ${num(ph.t)} mm. `}${t(SOURCE[ph.src])}`;
        } },
        mm('cH', 'Altura do celular', 100, 200, 0.1, 150, custom), mm('cW', 'Largura do celular', 50, 100, 0.1, 72, custom), mm('cT', 'Espessura do celular', 5, 16, 0.1, 8, custom),
        mm('cR', 'Raio dos cantos', 0.5, 20, 0.1, 10, custom),
        mm('cCamX', 'Câmera: distância da borda esquerda', 0, 80, 0.1, 5, custom), mm('cCamY', 'Câmera: distância do topo', 0, 80, 0.1, 5, custom),
        mm('cCamW', 'Câmera: largura', 5, 95, 0.1, 25, custom), mm('cCamH', 'Câmera: altura', 5, 95, 0.1, 45, custom), mm('cCamR', 'Câmera: raio dos cantos', 0.5, 40, 0.1, 10, custom), mm('cBump', 'Quanto a câmera passa das costas', 0, 8, 0.1, 2.5, custom),
        { key: 'cSide', label: 'Lado dos botões (visto por trás)', type: 'segmented', options: [{ value: '-1', label: 'Esquerda' }, { value: '1', label: 'Direita' }], default: '-1', show: custom },
        mm('cVol', 'Volume: distância do topo', 0, 150, 0.1, 30, custom), mm('cVolL', 'Volume: comprimento (0 = sem)', 0, 50, 0.1, 20, custom),
        mm('cPow', 'Liga/desliga: distância do topo', 0, 150, 0.1, 60, custom), mm('cPowL', 'Liga/desliga: comprimento (0 = sem)', 0, 50, 0.1, 11, custom),
        { key: 'showPhone', label: 'Mostrar o celular na capa (só na tela)', type: 'toggle', default: false },
      ],
    },
    {
      title: 'Peças',
      icon: 'puzzle',
      fields: [
        { key: 'make', label: 'O que gerar', type: 'chips', options: [{ value: 'one', label: 'Capa inteira' }, { value: 'swap', label: 'Moldura + fundo trocável' }, { value: 'test', label: 'Teste de encaixe' }], default: 'one' },
        { key: 'body', label: 'Estilo da capa', type: 'chips', options: [{ value: 'full', label: 'Completa' }, { value: 'bones', label: 'Esqueleto' }, { value: 'waist', label: 'Ampulheta' }, { value: 'cross', label: 'Em X' }], default: 'full', show: (p) => p.make === 'one' },
        { key: 'bodyNote', type: 'note', text: 'Garras protegem as quinas e o fundo vira só um desenho fino. As laterais ficam livres. O padrão entra gravado, em relevo ou em outra cor.', show: isBare },
        mm('skelW', 'Largura dos braços', 4, 16, 0.5, 7, isBare), mm('skelGrip', 'Tamanho das garras', 10, 26, 0.5, 16, isBare),
        { key: 'swapPart', label: 'Partes', type: 'segmented', options: [{ value: 'both', label: 'As duas' }, { value: 'back', label: 'Só o fundo' }, { value: 'frame', label: 'Só a moldura' }], default: 'both', show: isSwap },
        mm('swapGap', 'Folga entre o fundo e a moldura', 0, 0.6, 0.01, 0.15, isSwap),
        { key: 'swapNote', type: 'note', text: 'O fundo entra por dentro da moldura e o próprio celular segura ele no lugar. Para trocar o visual, imprima só outro fundo.', show: isSwap },
        { key: 'testNote', type: 'note', text: 'Um molde fino e rápido de imprimir: o celular precisa entrar nele, com as câmeras no centro dos furos e os botões nos vãos.', show: test },
        { key: 'testSize', type: 'note', text: (p) => {
          const { w, h } = phoneOf(p), inner = (v) => num(v + 2 * p.gap), outer = (v) => num(v + 2 * (p.gap + TEST_WALL));
          return t('Depois de imprimir, meça no meio dos lados, longe dos cantos e do vão do conector. Por dentro: {a} × {b} mm. Por fora: {c} × {d} mm. Se der diferente, confira a escala no fatiador.', { a: inner(w), b: inner(h), c: outer(w), d: outer(h) });
        }, show: test },
        { key: 'material', label: 'Material', type: 'segmented', options: [{ value: 'tpu', label: 'TPU' }, { value: 'rigid', label: 'PLA ou PETG' }], default: 'tpu', also: (v) => ({ gap: GAP[v] }) },
        { key: 'materialNote', type: 'note', text: (p) => t(p.material === 'rigid' ? 'Folga recomendada em volta do celular: {n} mm. Material duro pode quebrar ao colocar o celular: use os cortes de encaixe e a trava mais forte nas quinas, como no preset "Para PLA ou PETG".' : 'Folga recomendada em volta do celular: {n} mm. Se for imprimir em PLA ou PETG, troque aqui: a folga muda junto.', { n: num(GAP[p.material] ?? GAP.tpu) }) },
        { key: 'liftNote', type: 'note', text: 'Com relevo para fora do fundo, a capa inteira precisa de suportes. Sem suportes: use altura 0 ou "Moldura + fundo trocável".', show: lifted },
      ],
    },
    {
      title: 'Padrão do fundo',
      icon: 'grid',
      fields: [
        { key: 'pattern', label: 'Padrão', type: 'catalog', options: PATTERN_OPTIONS, default: 'weave', tile, scene, also: (v) => sized(v) },
        { key: 'patFile', label: 'Arquivo em preto e branco', type: 'shapes', default: '', show: (p) => p.pattern === 'file' },
        { key: 'patIcon', label: 'Ícone', type: 'icon', options: ICON_OPTIONS.filter((o) => o.value !== 'none'), default: 'heart', show: (p) => p.pattern === 'icons' },
        { key: 'patMode', label: 'Efeito', type: 'chips', options: [{ value: 'cut', label: 'Vazado' }, { value: 'color', label: 'Outra cor' }, { value: 'engraved', label: 'Gravado' }, { value: 'raised', label: 'Relevo' }], default: 'cut', show: plain },
        { key: 'bareNote', type: 'note', text: 'Neste estilo de capa o padrão não pode ser vazado: escolha outra cor, gravado ou relevo.', show: (p) => isBare(p) && drawn(p) && (p.patMode === 'cut' || !plain(p)) },
        { key: 'chainNote', type: 'note', text: 'Elos soltos e entrelaçados deixam o fundo mole como tecido. A malha já sai montada: imprima sem suportes e mexa nos elos para soltar. Fundo com 2,4 mm ou mais facilita.', show: isChain },
        mm('patDepth', 'Profundidade', 0.2, 2, 0.1, 0.6, (p) => plain(p) && p.patMode !== 'cut'),
        mm('patW', 'Largura do desenho', 4, 100, 0.5, 30, (p) => p.pattern === 'file'),
        { key: 'patRepeat', label: 'Repetir lado a lado', type: 'toggle', default: false, show: (p) => p.pattern === 'file' },
        mm('patSize', 'Tamanho', 0.8, 30, 0.1, 9, (p) => drawn(p) && p.pattern !== 'file'),
        mm('patGap', 'Espaço entre os desenhos', 0.4, 12, 0.1, 1.6, (p) => plain(p) && (p.pattern !== 'file' || p.patRepeat)),
        { key: 'patRot', label: 'Rotação', type: 'range', min: -180, max: 180, step: 1, unit: '°', default: 0, show: drawn },
        mm('patX', 'Posição X (horizontal)', -50, 50, 0.1, 0, drawn), mm('patY', 'Posição Y (vertical)', -80, 80, 0.1, 0, drawn),
        { key: 'patRound', label: 'Cantos arredondados', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 0, show: cells },
        { key: 'patFade', label: 'Degradê', type: 'chips', options: FADE_OPTIONS, default: 'none', show: cells },
        { key: 'patFadeSize', label: 'Tamanho do degradê', type: 'range', min: 10, max: 100, step: 5, unit: '%', default: 100, show: (p) => cells(p) && p.patFade !== 'none' },
        { key: 'patSeed', label: 'Variação (sorteio)', type: 'range', min: 1, max: 100, step: 1, default: 1, show: (p) => isSeeded(p.pattern) },
        mm('patMargin', 'Margem até a borda', 1, 20, 0.1, 4, drawn), mm('camClear', 'Margem em volta da câmera', 0, 15, 0.1, 1.5, drawn),
        { key: 'patInvert', label: 'Inverter (trocar cheio por vazio)', type: 'toggle', default: false, show: (p) => plain(p) && p.patMode !== 'cut' },
      ],
    },
    {
      title: 'Bordas',
      icon: 'square-round',
      fields: [
        { key: 'edgeType', label: 'Tipo de borda', type: 'segmented', options: [{ value: 'round', label: 'Arredondada' }, { value: 'chamfer', label: 'Chanfrada' }, { value: 'flat', label: 'Reta' }], default: 'round' },
        mm('edgeR', 'Tamanho do arredondamento ou chanfro', 0.4, 6, 0.1, 3, (p) => p.edgeType !== 'flat'),
        mm('wallT', 'Espessura da lateral', 1, 4, 0.1, 1.8), mm('backT', 'Espessura do fundo', 1.6, 4, 0.1, 2),
        mm('bumper', 'Reforço dos cantos', 0, 3, 0.1, 0),
        mm('lipH', 'Altura da borda acima da tela', 0.6, 3, 0.1, 1.4), mm('lip', 'Quanto a borda cobre a tela', 0, 2, 0.1, 0.9),
        { key: 'hold', label: 'Trava que segura o celular', type: 'segmented', options: [{ value: 'around', label: 'Em toda a volta' }, { value: 'corners', label: 'Mais forte nas quinas' }], default: 'around' },
        mm('midLip', 'Quanto a borda cobre a tela fora das quinas', 0, 1, 0.05, 0.2, (p) => p.hold === 'corners' && !isBare(p) && !test(p)),
        { key: 'relief', label: 'Cortes para facilitar o encaixe', type: 'toggle', default: false },
        { key: 'reliefNote', type: 'note', text: 'Dois cortes na parte de cima deixam a capa abrir para o celular entrar. Ideal para material duro, como PLA ou PETG. Ao lado de um vão inteiro de botões o corte não é feito: o vão já cumpre esse papel.', show: (p) => p.relief },
        { key: 'reliefAt', label: 'Onde cortar', type: 'segmented', options: [{ value: 'sides', label: 'Nas laterais' }, { value: 'top', label: 'No topo' }], default: 'sides', show: (p) => p.relief },
        mm('reliefW', 'Largura do corte', 0.6, 8, 0.1, 1.5, (p) => p.relief), mm('reliefPos', 'Distância do corte até a quina', 0, 20, 0.5, 1, (p) => p.relief),
        { key: 'wall', label: 'Textura da lateral', type: 'chips', options: WALL_OPTIONS, default: 'none' },
        mm('wallSize', 'Tamanho do desenho', 2, 20, 0.5, 5, (p) => p.wall !== 'none'), mm('wallDepth', 'Relevo da textura', 0.2, 1.5, 0.1, 0.6, (p) => p.wall !== 'none'),
      ],
    },
    {
      title: 'Câmera',
      icon: 'camera',
      fields: [
        { key: 'camStyle', label: 'Abertura', type: 'segmented', options: [{ value: 'lens', label: 'Um furo por lente' }, { value: 'window', label: 'Janela única' }], default: 'lens' },
        { key: 'camNote', type: 'note', text: 'Nos aparelhos com as câmeras sobre uma parte alta, o furo abre em volta dela toda.', show: (p) => p.camStyle === 'lens' && (!framed(p) || p.camFill) },
        mm('camGap', 'Folga em volta das lentes', 0.1, 3, 0.05, 0.3),
        { key: 'camGuard', label: 'Protetor de câmera', type: 'chips', options: [{ value: 'none', label: 'Nenhum' }, { value: 'ring', label: 'Anel em cada furo' }, { value: 'plate', label: 'Placa' }, { value: 'frame', label: 'Moldura' }, { value: 'contour', label: 'Contorno' }], default: 'ring' },
        { key: 'camFill', label: 'Manter o fundo dentro do protetor', type: 'toggle', default: false, show: (p) => framed(p) && p.camStyle === 'lens' },
        { key: 'camFlash', label: 'Contornar o flash também', type: 'toggle', default: true, show: (p) => p.camGuard === 'contour' && !isEmpty(cameraRegions(phoneOf(p)).small) },
        mm('contourGap', 'Distância até as lentes', 0, 4, 0.1, 0.6, (p) => p.camGuard === 'contour'),
        mm('contourCurve', 'Suavidade da curva', 0, 20, 0.5, 6, (p) => p.camGuard === 'contour'),
        mm('guardW', 'Largura do protetor', 0.8, 8, 0.1, 1.6, guarded),
        mm('guardH', 'Altura do protetor (0 = rente ao fundo)', 0, 6, 0.1, 0, guarded),
        { key: 'bumpNote', type: 'note', text: (p) => {
          const over = phoneOf(p).bump - tuned(p).backT - (guarded(p) ? p.guardH : 0);
          return over > 0.05 ? t('A lente ainda passa {n} mm da capa. Para protegê-la, aumente a altura do protetor ou a espessura do fundo.', { n: num(over) }) : t('A lente fica {n} mm para dentro da capa: está protegida.', { n: num(Math.max(0, -over)) });
        } },
      ],
    },
    {
      title: 'Botões e aberturas',
      icon: 'toggle-right',
      fields: [
        { key: 'buttons', label: 'Botões', type: 'segmented', options: [{ value: 'cover', label: 'Cobertos' }, { value: 'open', label: 'Abertos' }, { value: 'slot', label: 'Vão inteiro' }], default: 'cover' },
        mm('slotR', 'Raio da curva do vão', 0, 5, 0.25, 2.5, (p) => (p.buttons === 'slot' || isBare(p)) && !test(p)),
        { key: 'slotNote', type: 'note', text: 'A lateral fica sem parede na altura dos botões, até a tela. Botões bem próximos dividem o mesmo vão.', show: (p) => p.buttons === 'slot' },
        { key: 'buttonNote', type: 'note', text: 'Botões cobertos precisam de material flexível (TPU), a não ser que fiquem soltos. Chave de silencioso, controle da câmera e botão com leitor de digital ficam sempre abertos.', show: (p) => p.buttons === 'cover' },
        { key: 'keyLoose', label: 'Botões em peças soltas', type: 'toggle', default: false, show: (p) => p.buttons === 'cover' && !isBare(p) && !test(p) },
        { key: 'keyNote', type: 'note', text: (p) => t('Cada botão sai separado e funciona até em PLA ou PETG. Encaixe por dentro da capa antes de pôr o celular: a aba não deixa sair por fora, e o celular segura por dentro. A lateral passa a ter pelo menos {n} mm.', { n: num(keyWall(p)) }), show: looseKeys },
        mm('keyGap', 'Folga dos botões soltos', 0.1, 0.5, 0.01, 0.2, looseKeys), mm('keyRise', 'Quanto o botão do celular salta', 0.2, 1, 0.1, 0.5, looseKeys),
        { key: 'bottom', label: 'Parte de baixo', type: 'segmented', options: [{ value: 'holes', label: 'Uma abertura para cada' }, { value: 'open', label: 'Abertura única' }], default: 'holes' },
      ],
    },
    {
      title: 'Extras',
      icon: 'wrench',
      fields: [
        { key: 'extraNote', type: 'note', text: 'Suporte, anel magnético e logo só entram na capa completa ou com fundo trocável.', show: (p) => isBare(p) || test(p) },
        { key: 'stand', label: 'Suporte para deixar em pé', type: 'toggle', default: false, show: (p) => !isBare(p) && !test(p) },
        { key: 'standNote', type: 'note', text: (p) => t('Sai montado da impressora e fica guardado rente ao fundo. Para usar, puxe pela ranhura e apoie a ponta da perna na borda de baixo da janela. O fundo passa a ter pelo menos {n} mm. Prefira PETG ou PLA: em TPU os pinos dobram.', { n: num(STAND_BACK) }), show: hasStand },
        { key: 'standOpen', label: 'Ver aberto (só na tela)', type: 'toggle', default: false, show: hasStand },
        mm('standLen', 'Comprimento do suporte', 45, 110, 1, 75, hasStand), mm('standW', 'Largura do suporte', 30, 56, 1, 42, hasStand),
        mm('standGap', 'Folga das dobradiças', 0.2, 0.6, 0.01, 0.35, hasStand),
        { key: 'magnet', label: 'Encaixe para anel magnético (MagSafe)', type: 'toggle', default: false, show: (p) => !isBare(p) && !test(p) && !hasStand(p) },
        { key: 'magnetNote', type: 'note', text: (p) => (canMagnet(p) ? 'Rebaixo por dentro do fundo para colar um anel de ímãs. Confira as medidas do seu anel. Em celular sem MagSafe, ele serve para prender acessórios magnéticos.' : 'O anel precisa de um fundo sem furos: em "Padrão do fundo", use Liso, outra cor, gravado ou relevo.'), show: (p) => p.magnet && !isBare(p) && !hasStand(p) && !test(p) },
        ...[['magOD', 'Diâmetro de fora do anel', 30, 62, 0.1, 56], ['magID', 'Diâmetro de dentro do anel', 10, 58, 0.1, 46], ['magDepth', 'Profundidade do encaixe', 0.3, 3, 0.1, 0.8]].map((a) => mm(a[0], a[1], a[2], a[3], a[4], a[5], (p) => p.magnet && canMagnet(p))),
        { key: 'magBar', label: 'Encaixe da barra de alinhamento', type: 'toggle', default: false, show: (p) => p.magnet && canMagnet(p) },
        mm('magX', 'Mover o anel (horizontal)', -15, 15, 0.1, 0, (p) => p.magnet && canMagnet(p)), mm('magY', 'Mover o anel (vertical)', -40, 40, 0.1, 0, (p) => p.magnet && canMagnet(p)),
        { key: 'logo', label: 'Logo da Apple', type: 'chips', options: [{ value: 'none', label: 'Nenhum' }, { value: 'hole', label: 'Furo redondo' }, { value: 'cut', label: 'Vazado' }, { value: 'color', label: 'Outra cor' }, { value: 'engraved', label: 'Gravado' }, { value: 'raised', label: 'Relevo' }], default: 'none', show: canLogo },
        { key: 'logoNote', type: 'note', text: 'O furo redondo deixa a logo do próprio aparelho à mostra. A posição é estimada: confira e ajuste. A logo é marca da Apple: use só em capas para você.', show: (p) => canLogo(p) && p.logo !== 'none' },
        mm('logoHole', 'Diâmetro do furo', 8, 44, 0.5, 24, (p) => canLogo(p) && p.logo === 'hole'), mm('logoSize', 'Altura da logo', 8, 50, 0.5, 18, (p) => canLogo(p) && !['none', 'hole'].includes(p.logo)),
        mm('logoDepth', 'Profundidade', 0.2, 2, 0.1, 0.6, (p) => canLogo(p) && ['color', 'engraved', 'raised'].includes(p.logo)),
        mm('logoX', 'Posição X (horizontal)', -20, 20, 0.1, 0, (p) => canLogo(p) && p.logo !== 'none'), mm('logoY', 'Posição Y (vertical)', -50, 50, 0.1, 0, (p) => canLogo(p) && p.logo !== 'none'),
      ],
    },
    {
      title: 'Texto',
      fields: [
        ...textFields({ text: '', font: 'righteous', size: 9 }),
        { key: 'textMode', label: 'Efeito', type: 'chips', options: [{ value: 'color', label: 'Outra cor' }, { value: 'engraved', label: 'Gravado' }, { value: 'raised', label: 'Relevo' }, { value: 'cut', label: 'Vazado' }], default: 'color' },
        { key: 'textCutNote', type: 'note', text: 'O texto atravessa o fundo. Letras fechadas, como O e A, ganham pequenas pontes para o miolo não cair.', show: (p) => p.textMode === 'cut' },
        mm('textDepth', 'Profundidade', 0.2, 2, 0.1, 0.6, (p) => p.textMode !== 'cut'),
        mm('textX', 'Posição X (horizontal)', -40, 40, 0.1, 0), mm('textY', 'Posição Y (vertical)', -80, 80, 0.1, -45),
        { key: 'textRot', label: 'Rotação', type: 'range', min: -180, max: 180, step: 1, unit: '°', default: 0 },
      ],
    },
    {
      title: 'Ajuste fino',
      icon: 'ruler',
      fields: [
        mm('gap', 'Folga em volta do celular', 0, 1, 0.01, GAP.tpu),
        mm('dH', 'Corrigir a altura do celular', -5, 5, 0.1, 0), mm('dW', 'Corrigir a largura do celular', -5, 5, 0.1, 0), mm('dT', 'Corrigir a espessura do celular', -2, 4, 0.1, 0),
        mm('camX', 'Mover a câmera (horizontal)', -5, 5, 0.1, 0), mm('camY', 'Mover a câmera (vertical)', -5, 5, 0.1, 0),
      ],
    },
    {
      title: 'Cores',
      fields: [
        { key: 'colorFrame', label: 'Capa / moldura', type: 'color', default: '#4b5563' },
        { key: 'backColor', label: 'Fundo em outra cor', type: 'toggle', default: false, show: (p) => p.make === 'one' },
        { key: 'colorBack', label: 'Fundo', type: 'color', default: '#8338ec', show: (p) => isSwap(p) || (p.make === 'one' && p.backColor) },
        { key: 'colorPattern', label: 'Padrão', type: 'color', default: '#06d6a0', show: (p) => plain(p) && ['color', 'raised'].includes(p.patMode) },
        { key: 'colorKeys', label: 'Botões', type: 'color', default: '#ffbe0b', show: looseKeys },
        { key: 'colorStand', label: 'Suporte', type: 'color', default: '#ffbe0b', show: hasStand },
        { key: 'colorLogo', label: 'Logo', type: 'color', default: '#ffffff', show: (p) => canLogo(p) && ['color', 'raised'].includes(p.logo) },
        { key: 'colorGuard', label: 'Protetor de câmera', type: 'color', default: '#ef476f', show: guarded },
        { key: 'colorText', label: 'Texto', type: 'color', default: '#ffffff', show: (p) => !!p.text.trim() && !['engraved', 'cut'].includes(p.textMode) },
      ],
    },
  ],
  filename: (p) => fileSafe(`${isSwap(p) && p.swapPart !== 'both' ? (p.swapPart === 'back' ? 'fundo' : 'moldura') : test(p) ? 'teste' : 'capa'}_${phoneOf(p).name || 'celular'}`),
  build: (p) => buildCase(p),
};
