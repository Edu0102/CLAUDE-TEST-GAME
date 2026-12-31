import { tr } from './lang.js';

// Preferências do aparelho: valem para todas as partidas
export const SIZES = [[0.85, tr('Pequena', 'Small')], [1, 'Normal'], [1.15, tr('Grande', 'Large')], [1.3, tr('Enorme', 'Huge')]];
// visual dos menus e painéis; legacy é o azul, sem tema
export const THEMES = { salao: tr('Salão', 'Hall'), runas: tr('Runas', 'Runes'), tapecaria: tr('Tapeçaria', 'Tapestry'), legacy: 'Legacy' };
const KEY = 'skergard.config';
const DEFAULTS = { ui: 1, fx: 1, music: 1, blood: true, theme: 'salao' };
const level = (v) => typeof v === 'number' && v >= 0 && v <= 1;
const VALID = { ui: (v) => SIZES.some(([k]) => k === v), fx: level, music: level, blood: (v) => typeof v === 'boolean', theme: (v) => Object.hasOwn(THEMES, v) };

// valor estragado ou de outra versão volta ao padrão
export function parse(text) {
  let saved = null;
  try { saved = JSON.parse(text); } catch { /* fica o padrão */ }
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, VALID[k](saved?.[k]) ? saved[k] : v]));
}

const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const settings = parse(read());

export function change(key, value) {
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* vale só nesta sessão */ }
}

// aumentar não pode espremer os painéis: em tela pequena, o tamanho para no que cabe
export const fitUi = (ui, width, height) => Math.min(ui, Math.max(1, Math.min(width / 900, height / 520)));
