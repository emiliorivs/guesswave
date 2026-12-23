// Guarda los puntajes en este navegador. Para un leaderboard en línea,
// basta con reemplazar getTop y add: ya son async.
const KEY = 'guesswave.scores.20s';
const LIMIT = 10;

export async function getTop() {
  try {
    const rows = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(rows) ? rows : [];
  } catch { return []; }
}

export async function add(entry) {
  const rows = [...await getTop(), entry].sort((a, b) => b.score - a.score).slice(0, LIMIT);
  try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch { /* sin almacenamiento */ }
  return rows;
}
