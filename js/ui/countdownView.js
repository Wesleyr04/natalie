/**
 * Exibição da contagem regressiva para o Natal (atualizada a cada segundo).
 */
import { qs, setText } from './dom.js';
import { getChristmasCountdown } from '../domain/countdown.js';

const pad = (n) => String(n).padStart(2, '0');

/** @param {() => Date} [now] */
export function initCountdown(now = () => new Date()) {
  const root = qs('.countdown');
  const label = qs('[data-countdown-label]', root);
  const units = {
    days: qs('[data-unit="days"]', root),
    hours: qs('[data-unit="hours"]', root),
    minutes: qs('[data-unit="minutes"]', root),
    seconds: qs('[data-unit="seconds"]', root),
  };
  const daysName = qs('.countdown__name', units.days.parentElement ?? root);
  let timer;

  function render() {
    const c = getChristmasCountdown(now());
    root.classList.toggle('is-christmas', c.isChristmas);
    if (c.isChristmas) {
      setText(label, 'Feliz Natal! Hoje é dia 25 de dezembro.');
      root.setAttribute('aria-label', 'Hoje é Natal');
      return;
    }
    setText(label, 'Faltam para o Natal');
    setText(daysName, c.days === 1 ? 'dia' : 'dias');
    setText(units.days, c.days);
    setText(units.hours, pad(c.hours));
    setText(units.minutes, pad(c.minutes));
    setText(units.seconds, pad(c.seconds));
    root.setAttribute('aria-label', `Faltam ${c.days} ${c.days === 1 ? 'dia' : 'dias'} e ${c.hours} ${c.hours === 1 ? 'hora' : 'horas'} para o Natal`);
  }

  function tick() {
    render();
    // Alinha o próximo disparo à virada do segundo para evitar "pulos".
    const ms = 1000 - (now().getTime() % 1000);
    timer = setTimeout(tick, ms + 5);
  }

  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (!document.hidden) tick();
  });

  tick();
}
