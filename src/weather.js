import { tr } from './lang.js';

// O clima vale para o arquipélago inteiro e para todos os clãs. Entre uma chuva ou ventania e outra, o tempo abre.
export const WEATHER = {
  clear: { name: tr('Tempo limpo', 'Clear skies'), icon: 'sun', hint: tr('sem efeito', 'no effect'), last: [80, 150] },
  rain: { name: tr('Chuva', 'Rain'), icon: 'rain', hint: tr('tropas em terra 20% mais lentas, 50% mais comida e o fogo se apaga', 'troops on land are 20% slower, 50% more food and fires go out'), last: [45, 75], speed: 0.8, food: 1.5 },
  wind: { name: tr('Ventania', 'Gale'), icon: 'wind', hint: tr('a floresta não esconde tropas, arqueiros erram 1 em cada 4 flechas e o fogo se espalha', 'forests do not hide troops, archers miss 1 in 4 arrows and fire spreads'), last: [45, 75], miss: 0.25 },
};

export function setWeather(w, type) {
  const [min, max] = WEATHER[type].last;
  w.weather = { type, until: w.time + min + w.rng() * (max - min) };
}

export function tickWeather(w) {
  if (w.time < w.weather.until) return;
  setWeather(w, w.weather.type !== 'clear' ? 'clear' : w.rng() < 0.5 ? 'rain' : 'wind');
  w.events.push({ type: 'weather', now: w.weather.type });
}
