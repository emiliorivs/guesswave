import { SCORE } from './config.js';

// streak = aciertos seguidos antes de esta canción
export function pointsFor({ remaining, duration, streak, multiplier }) {
  const speed = SCORE.speed * Math.max(0, Math.min(1, remaining / duration));
  const bonus = Math.min(SCORE.streakMax, streak * SCORE.streakStep);
  return Math.round((SCORE.base + speed + bonus) * multiplier);
}
