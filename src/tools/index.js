// Registro de ferramentas. Cada ferramenta agrupa modelos e presets;
// as marcadas com `soon` aparecem no menu como "em breve".
import { getModel } from '../models/index.js';

const keychain = {
  id: 'keychain',
  name: 'Gerador de Chaveiros',
  icon: 'key',
  description: 'Chaveiros personalizados com nome, ícones, pet tags e spinners.',
  models: ['name', 'initial', 'pet', 'spinner', 'luggage'].map(getModel),
  presets: [
    { id: 'classic', name: 'Nome clássico', model: 'name', params: {} },
    { id: 'bubble', name: 'Bolha divertida', model: 'name', params: {
      text: 'Davi', font: 'luckiest-guy', size: 13, baseType: 'bubble', bubble: 3.5, colorBase: '#118ab2', colorText: '#ffffff' } },
    { id: 'love', name: 'Coração romântico', model: 'name', params: {
      text: 'Amor', font: 'lobster', baseType: 'heart', border: 4, colorBase: '#ef476f', colorText: '#ffffff', holePos: 'top' } },
    { id: 'gamer', name: 'Gamer', model: 'name', params: {
      text: 'PLAYER 1', font: 'orbitron', size: 8, baseType: 'badge', icon: 'gamepad', iconPos: 'left', iconSize: 10,
      colorBase: '#1b1b1f', colorText: '#06d6a0' } },
    { id: 'minimal', name: 'Contorno minimalista', model: 'name', params: {
      text: 'Lucas', font: 'comfortaa', baseType: 'outline', border: 2, colorBase: '#ffffff', colorText: '#1b1b1f' } },
    { id: 'summer', name: 'Onda de verão', model: 'name', params: {
      text: 'Praia', font: 'righteous', baseType: 'wave', icon: 'sun', iconPos: 'left', colorBase: '#118ab2', colorText: '#ffd166' } },
    { id: 'star', name: 'Estrela flush', model: 'name', params: {
      text: 'Bia', font: 'fredoka', size: 14, baseType: 'circle', icon: 'star', iconPos: 'top', iconSize: 8, style: 'flush',
      colorBase: '#8338ec', colorText: '#ffd166' } },
    { id: 'initial', name: 'Inicial clássica', model: 'initial', params: {} },
    { id: 'initial-bubble', name: 'Inicial bolha', model: 'initial', params: {
      text: 'Helena', baseType: 'bubble', initFont: 'luckiest-guy', font: 'dancing-script', colorInit: '#06d6a0', colorName: '#1b1b1f' } },
    { id: 'pet-bone', name: 'Osso para cachorro', model: 'pet', params: {} },
    { id: 'pet-heart', name: 'Coração para gato', model: 'pet', params: {
      shape: 'heart', text: 'Mia', icon: 'paw', font: 'fredoka', colorBase: '#ef476f' } },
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
    { id: 'paint-bw', name: 'Preto e branco', model: 'paint', params: { filaments: [
      { color: '#1b1b1f', td: 0.6, z: 0 }, { color: '#7b7f86', td: 1.8, z: 0.8 }, { color: '#f5f5f5', td: 2.6, z: 1.36 }] } },
    { id: 'paint-ocean', name: 'Oceano', model: 'paint', params: { filaments: [
      { color: '#0b132b', td: 0.8, z: 0 }, { color: '#118ab2', td: 2.2, z: 0.72 }, { color: '#06d6a0', td: 3.5, z: 1.2 }, { color: '#f5f5f5', td: 2.6, z: 1.6 }] } },
    { id: 'paint-sepia', name: 'Sépia', model: 'paint', params: { filaments: [
      { color: '#2b1d14', td: 0.8, z: 0 }, { color: '#7f5539', td: 1.8, z: 0.8 }, { color: '#ddb892', td: 3, z: 1.36 }, { color: '#fff8e7', td: 2.8, z: 1.76 }] } },
    { id: 'paint-portrait', name: 'Retrato invertido', model: 'paint', params: { invert: true, contrast: 120, filaments: [
      { color: '#f5f5f5', td: 2.6, z: 0 }, { color: '#7b7f86', td: 1.8, z: 0.8 }, { color: '#1b1b1f', td: 0.6, z: 1.6 }] } },
  ],
};

export const TOOLS = [
  keychain,
  paint,
  { id: 'signs', name: 'Placas e letreiros', icon: 'signpost', soon: true },
  { id: 'boxes', name: 'Caixas e organizadores', icon: 'package', soon: true },
  { id: 'litho', name: 'Litofanias', icon: 'image', soon: true },
  { id: 'cookie', name: 'Cortadores de biscoito', icon: 'cookie', soon: true },
];

export const getTool = (id) => TOOLS.find((t) => t.id === id && !t.soon) || keychain;

/** Ferramenta que contém o modelo. */
export const toolOfModel = (m) => TOOLS.find((t) => t.models?.includes(m));
