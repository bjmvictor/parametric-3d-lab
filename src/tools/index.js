// Registro de ferramentas. Cada ferramenta agrupa modelos e presets;
// as marcadas com `soon` aparecem no menu como "em breve".
import { getModel } from '../models/index.js';
import { lookOf } from '../models/clickerCustom.js';
import { FILAMENT_LIBRARY } from '../core/filamentLibrary.js';

/** Paleta da biblioteca de filamentos pelos nomes. */
const pal = (...names) => names.map((n) => ({ ...FILAMENT_LIBRARY.find((f) => f.name === n), z: 0 }));

const keychain = {
  id: 'keychain',
  name: 'Chaveiros',
  icon: 'key',
  description: 'Chaveiros, tags, etiquetas, spinners e outros objetos com nome, ícones e formas.',
  models: ['name', 'initial', 'flower', 'cheese', 'pet', 'spinner', 'luggage'].map(getModel),
  presets: [
    { id: 'classic', name: 'Nome clássico', model: 'name', params: {} },
    { id: 'bubble', name: 'Bolha divertida', model: 'name', params: {
      text: 'Davi', font: 'luckiest-guy', size: 13, baseType: 'bubble', bubble: 3.5, colorBase: '#118ab2', colorText: '#ffffff' } },
    { id: 'love', name: 'Coração romântico', model: 'name', params: {
      text: 'Amor', font: 'lobster', baseType: 'heart', border: 4, colorBase: '#ef476f', colorText: '#ffffff', holePos: 'top',
      holeMode: 'simple', holeX: -14, holeZ: 3 } },
    { id: 'gamer', name: 'Gamer', model: 'name', params: {
      text: 'PLAYER 1', font: 'orbitron', size: 8, baseType: 'badge', icon: 'gamepad', iconPos: 'left', iconSize: 10,
      colorBase: '#1b1b1f', colorText: '#06d6a0' } },
    { id: 'minimal', name: 'Contorno minimalista', model: 'name', params: {
      text: 'Lucas', font: 'comfortaa', baseType: 'outline', border: 2, colorBase: '#ffffff', colorText: '#1b1b1f' } },
    { id: 'summer', name: 'Onda de verão', model: 'name', params: {
      text: 'Praia', font: 'righteous', baseType: 'wave', border: 4, icon: 'sun', iconPos: 'left', colorBase: '#118ab2', colorText: '#ffd166' } },
    { id: 'star', name: 'Estrela flush', model: 'name', params: {
      text: 'Bia', font: 'fredoka', size: 14, baseType: 'circle', icon: 'star', iconPos: 'top', iconSize: 8, style: 'flush',
      colorBase: '#8338ec', colorText: '#ffd166' } },
    { id: 'initial', name: 'Inicial clássica', model: 'initial', params: {} },
    { id: 'initial-bubble', name: 'Inicial bolha', model: 'initial', params: {
      text: 'Helena', baseType: 'bubble', initFont: 'luckiest-guy', font: 'dancing-script', colorInit: '#06d6a0', colorName: '#1b1b1f' } },
    { id: 'initial-border', name: 'Inicial com contorno', model: 'initial', params: {
      text: 'Laura', useBorder: true, initFont: 'bebas-neue', initSize: 40, colorInit: '#ffafcc', colorName: '#3a0ca3', holeMode: 'simple' } },
    { id: 'initial-cookie', name: 'Inicial cookie', model: 'initial', params: {
      text: 'Bruna', initBold: 1, initRound: 100, tex: 'cookie', colorInit: '#c68642', colorTex: '#4a2511', colorOutline: '#fff3e0', colorName: '#4a2511' } },
    { id: 'flower', name: 'Flor', model: 'flower', params: {} },
    { id: 'flower-daisy', name: 'Margarida', model: 'flower', params: {
      text: 'Ana', petals: 12, petalShape: 'pointed', petalW: 1.2, center: 0.42, colorPetals: '#ffffff', colorCenter: '#ffd166', colorText: '#5a3e00' } },
    { id: 'cheese-block', name: 'Queijo em bloco', model: 'cheese', params: {} },
    { id: 'cheese', name: 'Queijo suíço', model: 'cheese', params: {
      text: 'Queijo', shape: 'wedge', holes: 14, bites: 3, through: false, seed: 7 } },
    { id: 'pet-bone', name: 'Osso para cachorro', model: 'pet', params: {} },
    { id: 'pet-heart', name: 'Coração para gato', model: 'pet', params: {
      shape: 'heart', text: 'Mia', icon: 'paw', font: 'fredoka', colorBase: '#ef476f',
      holeX: -11, textZ: 4, iconRot: 45, iconX: 7 } },
    { id: 'spinner', name: 'Spinner estrela', model: 'spinner', params: {} },
    { id: 'spinner-moon', name: 'Spinner lua', model: 'spinner', params: {
      text: 'Sonhe', font: 'pacifico', icon: 'moon', colorFrame: '#1b1b1f', colorDisc: '#ffd166', colorText: '#8338ec' } },
    { id: 'luggage', name: 'Bagagem viagem', model: 'luggage', params: {} },
    { id: 'luggage-school', name: 'Etiqueta escolar', model: 'luggage', params: {
      text: 'ALICE\n3º ano B', font: 'fredoka', size: 7, slotPos: 'top', colorBase: '#06d6a0', colorText: '#ffffff' } },
  ],
};

const paint = {
  id: 'paint',
  name: 'Pintura com filamento',
  icon: 'layers',
  description: 'Transforme uma imagem em um quadro colorido trocando o filamento camada a camada (estilo HueForge).',
  models: ['paint'].map(getModel),
  presets: [
    { id: 'paint-default', name: 'Pôr do sol', model: 'paint', params: {} },
    { id: 'paint-bw', name: 'Preto e branco', model: 'paint', params: { filaments: pal('Preto', 'Cinza escuro', 'Cinza', 'Cinza claro', 'Branco') } },
    { id: 'paint-ocean', name: 'Oceano', model: 'paint', params: { filaments: pal('Azul-marinho', 'Azul', 'Ciano', 'Turquesa', 'Branco') } },
    { id: 'paint-sepia', name: 'Sépia', model: 'paint', params: { filaments: pal('Chocolate', 'Marrom', 'Dourado', 'Bege', 'Branco') } },
    { id: 'paint-portrait', name: 'Retrato', model: 'paint', params: { filaments: pal('Preto', 'Marrom', 'Pele', 'Rosa', 'Branco') } },
    { id: 'paint-nature', name: 'Natureza', model: 'paint', params: { filaments: pal('Preto', 'Verde escuro', 'Verde', 'Amarelo', 'Branco') } },
    { id: 'paint-classic', name: 'Clássico (brilho)', model: 'paint', params: { mapping: 'luma', filaments: pal('Preto', 'Cinza', 'Branco') } },
  ],
};

const clicker = {
  id: 'clicker',
  name: 'Gerador de clickers',
  icon: 'mouse-pointer-click',
  description: 'Peças que clicam de verdade, com um switch de teclado mecânico dentro. Tampa e base saem prontas para encaixar.',
  models: ['clicker-text', 'clicker-keys', 'clicker-custom'].map(getModel),
  presets: [
    { id: 'clicker-text', name: 'Texto que clica', model: 'clicker-text', params: {} },
    { id: 'clicker-bubble', name: 'Clicker bolha', model: 'clicker-text', params: {
      text: 'Bia', font: 'fredoka', size: 16, baseType: 'bubble', border: 4, icon: 'heart', iconPos: 'right', colorBase: '#8338ec', colorCap: '#ffafcc', colorText: '#8338ec' } },
    { id: 'clicker-fit', name: 'Teste de encaixe', model: 'clicker-text', params: { text: '', hole: false } },
    { id: 'clicker-keys', name: 'Teclado com nome', model: 'clicker-keys', params: {} },
    { id: 'clicker-wasd', name: 'Teclas de jogo', model: 'clicker-keys', params: {
      text: 'W\nASD', font: 'orbitron', caseShape: 'rows', holePos: 'right', wall: 'diamond', wallSize: 4, wallDepth: 0.8, colorBase: '#1b1b1f', colorCap: '#1b1b1f', colorText: '#06d6a0' } },
    { id: 'clicker-cookie', name: 'Cookie que clica', model: 'clicker-custom', params: lookOf('cookie') },
    { id: 'clicker-bonbon', name: 'Bombom que clica', model: 'clicker-custom', params: lookOf('bonbon') },
    { id: 'clicker-ball', name: 'Bola de captura', model: 'clicker-custom', params: lookOf('ball') },
    { id: 'clicker-stop', name: 'Botão de stop', model: 'clicker-custom', params: lookOf('stop') },
    { id: 'clicker-piano', name: 'Piano que clica', model: 'clicker-custom', params: lookOf('piano') },
    { id: 'clicker-paw', name: 'Pata que clica', model: 'clicker-custom', params: lookOf('icon') },
  ],
};

const phoneCase = {
  id: 'phone-case',
  name: 'Capinhas de celular',
  icon: 'smartphone',
  description: 'Capas sob medida para os celulares mais procurados: escolha bordas, protetor de câmera e o padrão do fundo num catálogo com prévia.',
  models: ['phone-case'].map(getModel),
  presets: [
    { id: 'case-weave', name: 'Trama vazada', model: 'phone-case', params: {} },
    { id: 'case-finger', name: 'Impressão digital', model: 'phone-case', params: { pattern: 'fingerprint', patSize: 1.6, patGap: 1.8 } },
    { id: 'case-triangles', name: 'Triângulos', model: 'phone-case', params: { pattern: 'triangles', patSize: 12, patGap: 1.6, edgeType: 'chamfer', bumper: 1.2 } },
    { id: 'case-halftone', name: 'Bolinhas em ondas', model: 'phone-case', params: { pattern: 'halftone', patSize: 3.6, patGap: 0.9 } },
    { id: 'case-rigid', name: 'Para PLA ou PETG', model: 'phone-case', params: { material: 'rigid', gap: 0.2, hold: 'corners', relief: true, keyLoose: true, lip: 0.6, camGuard: 'none' } },
    { id: 'case-carbon', name: 'Fibra de carbono', model: 'phone-case', params: { pattern: 'carbon', patSize: 2.4, patGap: 0.5, patMode: 'color', colorFrame: '#1b1b1f', colorPattern: '#4b5563', colorGuard: '#4b5563' } },
    { id: 'case-stand', name: 'Com suporte', model: 'phone-case', params: { pattern: 'none', stand: true, camGuard: 'none', colorFrame: '#1b1b1f', colorStand: '#4b5563' } },
    { id: 'case-bones', name: 'Esqueleto', model: 'phone-case', params: { body: 'bones', pattern: 'lowpoly', patSize: 9, patGap: 0.6, patMode: 'engraved', patDepth: 0.4, camGuard: 'none', colorFrame: '#1b1b1f' } },
    { id: 'case-waist', name: 'Ampulheta', model: 'phone-case', params: { body: 'waist', pattern: 'none', camStyle: 'window', camGuard: 'none', colorFrame: '#ef2b2d' } },
    { id: 'case-chain', name: 'Cota de malha', model: 'phone-case', params: { pattern: 'chain', patSize: 9, backT: 2.4, camGuard: 'none', colorFrame: '#8d99ae' } },
    { id: 'case-arcs', name: 'Leques', model: 'phone-case', params: { pattern: 'arcs', patSize: 1.4, patGap: 1.8, patMode: 'engraved', patDepth: 0.8, camGuard: 'none', wall: 'ribs', wallSize: 3, colorFrame: '#8f9a90' } },
    { id: 'case-zebra', name: 'Zebra', model: 'phone-case', params: { pattern: 'zebra', patSize: 6.5, patGap: 3.2, patMode: 'color', camGuard: 'plate', colorFrame: '#1b1b1f', colorPattern: '#ffffff', colorGuard: '#ffffff' } },
    { id: 'case-tiger', name: 'Tigre', model: 'phone-case', params: { pattern: 'tiger', patSize: 9, patGap: 5, patMode: 'color', camGuard: 'plate', colorFrame: '#1b1b1f', colorPattern: '#fb8500', colorGuard: '#fb8500' } },
    { id: 'case-giraffe', name: 'Girafa', model: 'phone-case', params: { pattern: 'giraffe', patSize: 17, patGap: 3, patMode: 'color', colorFrame: '#f3d9a4', colorPattern: '#7f5539', colorGuard: '#7f5539' } },
    { id: 'case-ladybug', name: 'Joaninha', model: 'phone-case', params: { pattern: 'ladybug', patSize: 15, patGap: 2.4, patMode: 'color', colorFrame: '#1b1b1f', colorPattern: '#e63946', colorGuard: '#1b1b1f' } },
    { id: 'case-swap', name: 'Fundo trocável', model: 'phone-case', params: {
      make: 'swap', pattern: 'honeycomb', patSize: 8, patGap: 1.4, patRound: 40, camGuard: 'plate', guardH: 1, colorBack: '#ff9f1c', colorGuard: '#1b1b1f' } },
    { id: 'case-bumper', name: 'Reforçada', model: 'phone-case', params: {
      pattern: 'none', bumper: 2.4, wallT: 2.4, backT: 2.4, edgeR: 3.6, wall: 'ribs', wallSize: 4, wallDepth: 0.6, camGuard: 'frame', colorFrame: '#118ab2', colorGuard: '#ffffff', text: 'Meu\ncelular', textY: -20, size: 12 } },
    { id: 'case-voronoi', name: 'Voronoi colorido', model: 'phone-case', params: { pattern: 'voronoi', patSize: 11, patGap: 1.6, patMode: 'color', colorFrame: '#ffffff', colorPattern: '#ffafcc', colorGuard: '#ef476f' } },
    { id: 'case-test', name: 'Teste de encaixe', model: 'phone-case', params: { make: 'test' } },
  ],
};

export const TOOLS = [
  keychain,
  clicker,
  phoneCase,
  paint,
  { id: 'signs', name: 'Placas e letreiros', icon: 'signpost', soon: true },
  { id: 'boxes', name: 'Caixas e organizadores', icon: 'package', soon: true },
  { id: 'litho', name: 'Litofanias', icon: 'image', soon: true },
  { id: 'cookie', name: 'Cortadores de biscoito', icon: 'cookie', soon: true },
];

export const getTool = (id) => TOOLS.find((t) => t.id === id && !t.soon) || keychain;

/** Ferramenta que contém o modelo. */
export const toolOfModel = (m) => TOOLS.find((t) => t.models?.includes(m));
