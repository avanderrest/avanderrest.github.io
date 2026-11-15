/* Gift Finder: does the tree get to specific things?

   - Mum, by her wish: "Judi Dench's new autobiography and a yoga mat" becomes a book by
     Judi Dench and a yoga mat, and the only fitness question left is which kind of mat.
   - Mum, by facts alone: loved Stephen Fry's autobiography, has a gym membership, goes to
     yoga there. Gym -> yoga classes -> a new mat -> cushioning must surface the thick mat,
     and the memoir shelf must be offered without Stephen Fry on it.
   - A bot answers every question at random, 300 times: it always reaches results, never
     loops, every idea fits the budget, and no child is offered a drinks or adult-only idea.
   - The catalogue: every path names a real question and a real answer. */
import { createGiftFinder, QUESTIONS, IDEAS, BUD, INT } from '../../gift-finder/sim.js';
import { mulberry32 } from '../../lib/rng.js';

function play(f, decide) {
  const asked = [];
  for (let n = 0; n < 60 && !f.done(); n++) {
    const q = f.current(); asked.push(q.id);
    const v = decide(q);
    if (q.multi) { for (const i of v) f.toggle('int', i); f.next(); }
    else if (q.text) { f.answer(q.id, v || ''); f.next(); }
    else if (q.past) { for (const c of v || []) f.toggle('pastGood', c); f.next(); }
    else f.pick(q.id, v);
  }
  return asked;
}

export default function () {
  const problems = [], notes = [];
  const base = { who: 'parent', age: 's', occ: 'b', budget: 1, style: 'useful' };

  // 1. by her wish
  {
    const f = createGiftFinder();
    const asked = play(f, (q) => ({ ...base, wish: 'Judi Dench’s new autobiography and a yoga mat', int: ['garden'], mat: 'thick' })[q.id] ?? (q.o ? '' : null));
    const r = f.results();
    const book = r.asked.find((x) => x.kind === 'book'), mat = r.asked.find((x) => x.id === 'yoga-mat');
    if (!book || book.person !== 'Judi Dench' || book.rel !== 'by') problems.push('wish: no book by Judi Dench ' + JSON.stringify(r.asked));
    if (!mat || mat.q !== 'extra thick 8mm yoga mat') problems.push('wish: mat search is ' + (mat && mat.q));
    for (const skip of ['fit', 'yoga', 'read']) if (asked.includes(skip)) problems.push(`wish: asked "${skip}" although the wish answered it`);
    if (!asked.includes('mat')) problems.push('wish: never asked which mat');
    notes.push(`wish: ${asked.length} questions, "${mat && mat.q}"`);
  }

  // 2. by facts alone
  {
    const f = createGiftFinder();
    const ans = { ...base, loved: 'Stephen Fry’s autobiography', int: ['read', 'fit'], lives: 'stage', fit: 'gym', gym: 'yoga', yoga: 'mat', mat: 'thick', rfmt: 'paper' };
    const asked = play(f, (q) => ans[q.id] ?? (q.o ? '' : null));
    const r = f.results();
    const top = r.ideas.slice(0, 3).map((x) => x.id);
    if (!top.includes('yoga-mat')) problems.push('facts: yoga mat not in the top three: ' + r.ideas.map((x) => x.id).join(', '));
    const mat = r.ideas.find((x) => x.id === 'yoga-mat');
    if (mat && mat.q !== 'extra thick 8mm yoga mat') problems.push('facts: mat search is ' + mat.q);
    if (!r.more.some((m) => m.person === 'Stephen Fry')) problems.push('facts: no "more like Stephen Fry"');
    if (!r.memoirs || !r.memoirs.not.includes('Stephen Fry')) problems.push('facts: memoir shelf missing or would show Fry again');
    if (asked.includes('read')) problems.push('facts: asked what she reads although the loved memoir said so');
    notes.push(`facts: ${asked.join('>')}; top ${top.join(', ')}`);
  }

  // 3. random answers
  {
    const rnd = mulberry32(2026);
    const pickOf = (l) => l[Math.floor(rnd() * l.length)];
    const wishes = ['', '', 'a kindle and some gin', 'Richard Osman’s new book', 'socks', 'a jigsaw, chocolates', 'yoga mat'];
    let runs = 0, empty = 0, maxQ = 0;
    for (let n = 0; n < 300; n++) {
      const f = createGiftFinder();
      const asked = play(f, (q) => {
        if (q.multi) { const k = 1 + Math.floor(rnd() * 3); return [...new Set(Array.from({ length: k }, () => pickOf(INT)[0]))]; }
        if (q.id === 'wish') return pickOf(wishes);
        if (q.id === 'loved') return pickOf(['', '', 'Stephen Fry’s autobiography', 'a spa day']);
        if (q.text) return '';
        if (q.past) return [];
        if (q.budget) return Math.floor(rnd() * BUD.length);
        return pickOf(q.o)[0];
      });
      if (!f.done()) { problems.push(`run ${n}: stuck at ${f.current().id}`); break; }
      maxQ = Math.max(maxQ, asked.length);
      const a = f.view(), r = f.results(), [bl, bh] = f.budget();
      runs++;
      if (!r.ideas.length && !r.asked.length) empty++;
      for (const g of r.ideas) {
        if (g.lo > bh * 1.1 || g.hi < bl * 0.5) problems.push(`run ${n}: ${g.id} (${g.lo}-${g.hi}) outside ${bl}-${bh}`);
        const idea = IDEAS.find((x) => x.id === g.id);
        if ((a.age === 'k' || a.age === 't') && !idea.ag.includes(a.age)) problems.push(`run ${n}: ${g.id} offered to age ${a.age}`);
      }
      if (problems.length > 8) break;
    }
    if (empty > runs * 0.05) problems.push(`${empty}/${runs} runs ended with nothing at all`);
    notes.push(`random: ${runs} runs, ${empty} empty, longest ${maxQ} questions`);
  }

  // 4. catalogue
  {
    const QBY = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
    for (const g of IDEAS) for (const path of g.alts) for (const [k, vs] of Object.entries(path)) {
      const opts = k === 'int' ? INT.map((x) => x[0]) : QBY[k].o.map((x) => x[0]);
      for (const v of vs) if (!opts.includes(v)) problems.push(`${g.id}: ${k}=${v} is not an answer`);
    }
    const ids = new Set(); for (const g of IDEAS) { if (ids.has(g.id)) problems.push('duplicate idea ' + g.id); ids.add(g.id); }
    notes.push(`${IDEAS.length} ideas`);
  }

  return { pass: problems.length === 0, detail: [...notes, ...problems].join('\n') };
}
