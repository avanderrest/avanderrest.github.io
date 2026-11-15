// Live: what "more like Stephen Fry's autobiography" and the actors' memoir shelf find in
// Open Library right now. Reported, never failed on: the catalogue changes and the test
// machine may be offline.
const G = window.__gift;
const show = (docs) => docs.map((d) => `${d.title} (${(d.author_name || [])[0]}, ${d.first_publish_year})`).join(' / ');
let out = [];
try {
  const fry = await G.likeThis('Stephen Fry');
  out.push(`like Fry: shelves ${fry.subjects.join(', ')} -> ${show(fry.books)}`);
  out.push(`actors shelf: ${show(await G.shelf(['Actors', 'Actresses', 'Theatrical producers and directors'], ['Stephen Fry']))}`);
  const dench = await G.books('Judi Dench', 'both');
  out.push(`Dench by: ${show(dench.by)}; about: ${show(dench.about)}`);
} catch (e) { out.push('offline: ' + e.message); }
return JSON.stringify({ pass: true, detail: out.join('\n') });
