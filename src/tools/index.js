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

export const TOOLS = [
  keychain,
  { id: 'signs', name: 'Placas e letreiros', icon: 'signpost', soon: true },
  { id: 'boxes', name: 'Caixas e organizadores', icon: 'package', soon: true },
  { id: 'litho', name: 'Litofanias', icon: 'image', soon: true },
  { id: 'cookie', name: 'Cortadores de biscoito', icon: 'cookie', soon: true },
];

export const getTool = (id) => TOOLS.find((t) => t.id === id && !t.soon) || keychain;
