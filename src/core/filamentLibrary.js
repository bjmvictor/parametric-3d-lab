// Biblioteca de filamentos comuns (PLA). TD = espessura (mm) em que o filamento fica quase opaco.
// Os TDs são valores típicos aproximados: para resultado mais fiel, use o TD medido do seu filamento.
export const FILAMENT_LIBRARY = [
  { name: 'Preto', color: '#111111', td: 0.6 },
  { name: 'Cinza escuro', color: '#545454', td: 1.2 },
  { name: 'Cinza', color: '#8e9089', td: 1.6 },
  { name: 'Cinza claro', color: '#d1d3d5', td: 2.2 },
  { name: 'Branco', color: '#f5f5f5', td: 3.0 },
  { name: 'Bege', color: '#f7e6de', td: 3.5 },
  { name: 'Marrom', color: '#7a4a2a', td: 1.4 },
  { name: 'Chocolate', color: '#4b2e1e', td: 0.9 },
  { name: 'Vermelho', color: '#c12e1f', td: 2.0 },
  { name: 'Vinho', color: '#7d1d2c', td: 1.2 },
  { name: 'Laranja', color: '#ff6a13', td: 3.0 },
  { name: 'Amarelo', color: '#f4d82a', td: 4.5 },
  { name: 'Dourado', color: '#e4bd68', td: 3.0 },
  { name: 'Verde', color: '#00ae42', td: 2.5 },
  { name: 'Verde escuro', color: '#2f5d34', td: 1.4 },
  { name: 'Turquesa', color: '#00b1b7', td: 3.0 },
  { name: 'Ciano', color: '#0086d6', td: 2.5 },
  { name: 'Azul', color: '#0a3c9a', td: 1.6 },
  { name: 'Azul-marinho', color: '#14213d', td: 1.0 },
  { name: 'Roxo', color: '#5e43b7', td: 1.6 },
  { name: 'Magenta', color: '#ec008c', td: 2.5 },
  { name: 'Rosa', color: '#f5809b', td: 3.5 },
  { name: 'Pele', color: '#e8b796', td: 3.5 },
];

export const libraryByColor = (hex) => FILAMENT_LIBRARY.find((f) => f.color.toLowerCase() === String(hex).toLowerCase());
