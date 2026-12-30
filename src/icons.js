// Ícones da interface (SVG do Lucide). Use pelo nome: icon('save').
import {
  createElement, Key, Type, CaseUpper, PawPrint, Disc3, Luggage, FilePlus, FolderOpen, Save, FilePen, FileUp, FileDown,
  Palette, Triangle, Box, Image, Share2, Download, ChevronDown, ChevronRight, RotateCcw, Maximize, X, Trash2, CircleHelp,
  Keyboard, Printer, Info, Signpost, Package, Cookie, Check, CircleDot, Rotate3d, ArrowUpFromLine, Eye,
  Layers, Plus, ImageUp, WandSparkles, FileText, ArrowDownUp, Flower2, Cheese, Puzzle, Ruler, File, Wrench, Upload, Globe, Moon, Sun,
  Pencil, Eraser, Undo2, Redo2, Coffee, Shapes, Smile, SlidersHorizontal, Droplets, Tag, RectangleHorizontal, CircleDashed, Copy, UnfoldVertical, MousePointerClick,
  Smartphone, Grid3x3, SquareRoundCorner, Camera, ToggleRight,
} from 'lucide';

const ICONS = {
  key: Key, type: Type, 'case-upper': CaseUpper, 'paw-print': PawPrint, 'disc-3': Disc3, luggage: Luggage,
  'file-plus': FilePlus, 'folder-open': FolderOpen, save: Save, 'file-pen': FilePen, 'file-up': FileUp, 'file-down': FileDown,
  palette: Palette, triangle: Triangle, box: Box, image: Image, 'share-2': Share2, download: Download,
  'chevron-down': ChevronDown, 'chevron-right': ChevronRight, 'rotate-ccw': RotateCcw, maximize: Maximize, x: X,
  'trash-2': Trash2, 'circle-help': CircleHelp, keyboard: Keyboard, printer: Printer, info: Info, signpost: Signpost,
  package: Package, cookie: Cookie, check: Check, 'circle-dot': CircleDot, 'rotate-3d': Rotate3d,
  'arrow-up-from-line': ArrowUpFromLine, eye: Eye,
  layers: Layers, plus: Plus, 'image-up': ImageUp, 'wand-sparkles': WandSparkles, 'file-text': FileText, 'arrow-down-up': ArrowDownUp,
  'flower-2': Flower2, cheese: Cheese, puzzle: Puzzle, ruler: Ruler,
  file: File, wrench: Wrench,upload: Upload, globe: Globe, moon: Moon, sun: Sun,
  pencil: Pencil, eraser: Eraser, 'undo-2': Undo2, 'redo-2': Redo2, coffee: Coffee, shapes: Shapes, smile: Smile, 'sliders-horizontal': SlidersHorizontal, droplets: Droplets, tag: Tag,
  'rectangle-horizontal': RectangleHorizontal, 'circle-dashed': CircleDashed, copy: Copy, 'unfold-vertical': UnfoldVertical, 'mouse-pointer-click': MousePointerClick,
  smartphone: Smartphone, grid: Grid3x3, 'square-round': SquareRoundCorner, camera: Camera, 'toggle-right': ToggleRight,
};

/** Cria o SVG do ícone. */
export function icon(name, { size = 16, cls = '', stroke = 2 } = {}) {
  const node = ICONS[name];
  if (!node) return document.createTextNode('');
  return createElement(node, {
    width: size, height: size, 'stroke-width': stroke, class: `lc lc-${name} ${cls}`.trim(), 'aria-hidden': 'true',
  });
}

/** Troca todo <i data-icon="nome" data-size="16"> do documento pelo SVG correspondente. */
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('i[data-icon]')) {
    el.replaceWith(icon(el.dataset.icon, { size: +(el.dataset.size || 16) }));
  }
}
