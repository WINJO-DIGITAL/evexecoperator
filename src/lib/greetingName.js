// The name a customer is greeted by. People type their title first ("MR JOSEPH
// T EXAMPLE"), so the first word alone gave "Hello MR". Titles are skipped, and
// a name typed all in capitals or all in small letters is tidied ("Joseph").
// With only a surname or an initial after the title, it stays formal ("Mr Smith").
// The same rule is in evexec/lib/greetingName.js, evexecoperator/src/lib/greetingName.js
// and evexecdriverapp/lib/greeting-name.ts: keep the three the same.
const TITLES = new Set(['mr', 'mrs', 'miss', 'ms', 'mx', 'dr', 'prof', 'professor', 'rev', 'reverend', 'sir']);

function tidy(word) {
  if (word.length < 2 || (word !== word.toUpperCase() && word !== word.toLowerCase())) return word;
  return word.toLowerCase().replace(/(^|[-'\u2019])(\p{L})/gu, (_m, sep, c) => sep + c.toUpperCase());
}

/** @param {string | null | undefined} name @param {string} [fallback] @returns {string} */
export function greetingName(name, fallback = 'there') {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  const bare = (w) => w.replace(/\./g, '').toLowerCase();
  let i = 0;
  while (i < words.length && (TITLES.has(bare(words[i])) || (i > 0 && /^(&|and)$/i.test(words[i])))) i += 1;
  const rest = words.slice(i);
  if (!rest.length) return fallback;
  const initial = /^\p{L}\.?$/u.test(rest[0]);
  if (i > 0 && (rest.length === 1 || initial)) {
    return [...words.slice(0, i).map((w) => (/^and$/i.test(w) ? 'and' : tidy(w))), tidy(rest[rest.length - 1])].join(' ');
  }
  return initial ? rest.map(tidy).join(' ') : tidy(rest[0]);
}
