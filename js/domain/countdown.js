/**
 * Contagem regressiva para o Natal (25 de dezembro, horário local).
 * Considera automaticamente a virada de ano.
 */

const MS = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 };

/**
 * Retorna o próximo 25/12 à meia-noite local ou null se HOJE for Natal.
 * @param {Date} now
 */
export function getNextChristmas(now) {
  const year = now.getFullYear();
  const christmas = new Date(year, 11, 25, 0, 0, 0, 0);
  if (now < christmas) return christmas;
  const dayAfter = new Date(year, 11, 26, 0, 0, 0, 0);
  if (now < dayAfter) return null;
  return new Date(year + 1, 11, 25, 0, 0, 0, 0);
}

/**
 * @param {Date} now
 * @returns {{ isChristmas: true } | { isChristmas: false, days: number, hours: number, minutes: number, seconds: number, target: Date }}
 */
export function getChristmasCountdown(now) {
  const target = getNextChristmas(now);
  if (!target) return { isChristmas: true };
  const diff = Math.max(0, target.getTime() - now.getTime());
  return {
    isChristmas: false,
    days: Math.floor(diff / MS.day),
    hours: Math.floor((diff % MS.day) / MS.hour),
    minutes: Math.floor((diff % MS.hour) / MS.minute),
    seconds: Math.floor((diff % MS.minute) / MS.second),
    target,
  };
}

