// ================================================================ the course backend: questions in, answers and progress out
// The single source of truth for this exchange is the backend overview page (docs/backend.md points to it):
// https://trainer-test.thetamusic.com/ssi/tachikawa/ostest/backend/overview.html
// Only a page that names a backend uses it: the test page sets window.BACKEND (src/dev-students.html) with its address and the
// chosen test student. With no backend, no student, or a course without this chapter's level, the game makes its own questions
// and nothing is sent. The game's side (which question goes on which island, how an answer is judged) is in realm-play.js.
//   LINK.session()        the course structure, this chapter's level and the saved playthrough, or null (once per page)
//   LINK.questions(counts) a new question set for this chapter's level
//   LINK.save(state, progress, answer)   one answer with the climb's checkpoint and the level's snapshot, saved in order
//   LINK.reset()          delete the saved playthrough (learning history stays)
// Each step is told to the page as a 'backend' event: { text, bad }.
const LINK = (() => {
  const FRONTEND = 'orchestra-adventures', STATE_VERSION = 1, FORMAT = 'orchestra-adventures-climb';
  const B = () => window.BACKEND;
  const tell = (text, bad = false) => dispatchEvent(new CustomEvent('backend', { detail: { text, bad } }));
  async function call(path, body) {
    const r = await fetch(B().url + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    let data = null; try { data = await r.json(); } catch (e) {}
    if (!r.ok || !data || typeof data !== 'object') { const err = new Error((data && data.error) || `HTTP ${r.status}`); err.status = r.status; throw err; }
    return data;
  }
  let who = null, ctx = null, pt = { id: null, revision: null }, levels = {}, numLevels = 0, saves = 0, chain = Promise.resolve(), sess = null;

  function session() {
    return sess || (sess = (async () => {
      const b = B(); if (!b || !b.url || !b.ready) return null;
      try { await b.ready; } catch (e) { return null; }
      const s = b.student;
      if (!s) return null;
      if (s.course_id == null || s.instrument_id == null) { tell(`${s.name} has no course or instrument, so this climb uses the game's own questions.`, true); return null; }
      who = s; ctx = { student_id: +s.id, frontend: FRONTEND, course_id: +s.course_id, instrument_id: +s.instrument_id };
      let data;
      try { data = await call('playthrough.php?' + new URLSearchParams(ctx)); } catch (err) { console.error('Backend lookup:', err); tell(`Could not reach the backend (${err.message}), so this climb uses the game's own questions and saves nothing.`, true); return null; }
      const cs = data.course_structure, lv = cs && Array.isArray(cs.levels) ? cs.levels : [];
      numLevels = lv.length;
      if (cs) dispatchEvent(new CustomEvent('course', { detail: { name: cs.course_name, levels: numLevels } }));   // the map and chapter list follow the course
      const level = lv.find((l) => l && l.level === CH.n);
      if (!level || !Array.isArray(level.question_types)) { tell(`${cs ? cs.course_name : 'The course'} has no level ${CH.n}, so this climb uses the game's own questions and saves nothing.`, true); return null; }
      const p = data.playthrough;
      if (p && Number.isSafeInteger(p.id) && Number.isSafeInteger(p.revision)) {
        pt = { id: p.id, revision: p.revision };
        ((p.summary && p.summary.levels) || []).forEach((l) => { if (l && Number.isSafeInteger(l.level)) levels[l.level] = !!l.complete; });
      }
      // a saved climb this game can pick up: the same format, this chapter, unfinished
      const st = p && p.state_version === STATE_VERSION && p.state && p.state.format === FORMAT ? p.state : null;
      if (st && Number.isSafeInteger(st.saves)) saves = st.saves;
      const resume = st && st.chapter === CH.n && Array.isArray(st.results) && st.results.some((r) => r == null) && st.results.some((r) => r != null) ? st : null;
      if (p && !st) console.warn('The saved playthrough was made by another version of this game; a new climb will replace it at the first answer.', p);
      return { student: s, course: cs, level, types: level.question_types, playthrough: p, resume };
    })());
  }

  async function questions(counts) {
    const body = { student_id: ctx.student_id, course_id: ctx.course_id, instrument_id: ctx.instrument_id, level: CH.n, counts };
    const data = await call('questions.php', body);
    if (!Array.isArray(data.questions)) throw new Error('The backend sent no questions.');
    return data.questions;
  }

  // Saves go one at a time, each with the revision the last one returned. When a save fails or its answer is lost, the saved
  // playthrough is looked up first: if it already holds this save (its state counts as many saves), it is not sent again.
  function save(state, progress, answer) {
    if (!ctx) return Promise.resolve(false);
    const n = ++saves;
    levels[progress.level] = progress.complete;
    const done = numLevels > 0 && Array.from({ length: numLevels }, (_, i) => levels[i + 1]).every(Boolean);
    const body = () => ({ action: 'save', ...ctx, playthrough_id: pt.id, revision: pt.revision, status: done ? 'completed' : 'in_progress',
      state_version: STATE_VERSION, state: { format: FORMAT, saves: n, ...state }, level_progress: progress, answer });
    const once = async () => { const r = await call('playthrough.php', body()); pt = { id: r.playthrough.id, revision: r.playthrough.revision }; };
    const reconcile = async () => {
      const data = await call('playthrough.php?' + new URLSearchParams(ctx)), p = data.playthrough;
      pt = p ? { id: p.id, revision: p.revision } : { id: null, revision: null };
      return !!(p && p.state && p.state.saves >= n);
    };
    return (chain = chain.then(async () => {
      try { await once(); }
      catch (err) {
        console.warn('Backend save:', err);
        try { if (!(await reconcile())) await once(); }
        catch (err2) { console.error('Backend save:', err2); tell(`An answer could not be saved (${err2.message}).`, true); return false; }
      }
      tell(`Saved answer ${n} (playthrough ${pt.id}, revision ${pt.revision}).`);
      return true;
    }));
  }

  async function reset() {
    await chain;
    if (!ctx) return false;
    const data = await call('playthrough.php?' + new URLSearchParams(ctx)), p = data.playthrough;
    if (!p) return true;
    await call('playthrough.php', { action: 'delete', student_id: ctx.student_id, playthrough_id: p.id, revision: p.revision });
    pt = { id: null, revision: null }; levels = {}; saves = 0;
    return true;
  }

  return { session, questions, save, reset, tell, get student() { return who; } };
})();
window.LINK = LINK;
