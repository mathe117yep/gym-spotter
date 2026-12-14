// "How did today compare?" — each exercise in a workout vs the last time it was done.
// An exercise given a reason (form focus, light day, ...) is "excluded": it still counts as
// volume, but it's left out of growth and never used as anyone's "last time".
import { e1rm, key } from './stats.js';

export const REASONS = [
  ['form', 'Focused on form'],
  ['tempo', 'Paused or tempo reps'],
  ['light', 'Light day or deload'],
  ['tired', 'Tired, sick or poor sleep'],
  ['sore', 'Sore or minor injury'],
  ['variation', 'New variation or equipment'],
  ['other', 'Other'],
  ['skip', "Don't count toward progression"],
];
export const REASON_LABEL = Object.fromEntries(REASONS);
// These describe the whole session, so they mark every exercise in the workout.
export const WHOLE_WORKOUT = new Set(['light', 'skip']);

// Mark each exercise that has a saved reason: ex.excluded = { reason, note }.
export function applyReasons(workouts, rows) {
  const byKey = new Map(rows.map(r => [`${r.workout_id}|${r.exercise_key}`, r]));
  for (const w of workouts) {
    for (const ex of w.exercises) ex.excluded = byKey.get(`${w.id}|${key(ex.name)}`) ?? null;
  }
  return workouts;
}

const summarize = sets => {
  const weighted = sets.some(s => s.weight > 0);
  let best = null, bestSet = null;
  for (const s of sets) {
    const v = e1rm(s.weight, s.reps);
    if (v != null && (best == null || v > best)) { best = v; bestSet = s; }
  }
  const top = Math.max(...sets.map(s => s.weight));
  return {
    sets,
    weighted,
    best,
    bestSet,
    top,
    topReps: Math.max(...sets.filter(s => s.weight === top).map(s => s.reps)),
    maxReps: Math.max(...sets.map(s => s.reps)),
    totalReps: sets.reduce((n, s) => n + s.reps, 0),
    volume: sets.reduce((n, s) => n + s.weight * s.reps, 0),
  };
};

const pct = (a, b) => (b ? ((a - b) / b) * 100 : 0);

// Verdict for one exercise: 'pr' | 'up' | 'same' | 'down', plus the main line explaining why.
function judge(now, prev, priorBest) {
  if (now.weighted && now.best != null && prev.best != null) {
    const diff = now.best - prev.best;
    if (priorBest != null && now.best > priorBest + 0.5) return { verdict: 'pr', diff };
    if (diff >= 1) return { verdict: 'up', diff };
    if (diff <= -1) return { verdict: 'down', diff };
    const v = pct(now.volume, prev.volume);
    return { verdict: v > 5 ? 'up' : v < -5 ? 'down' : 'same', diff, byVolume: true };
  }
  if (now.weighted) {
    // Every set was high-rep: compare the heaviest weight, then reps at it.
    if (now.top !== prev.top) return { verdict: now.top > prev.top ? 'up' : 'down', byTop: true };
    const r = now.topReps - prev.topReps;
    return { verdict: r > 0 ? 'up' : r < 0 ? 'down' : 'same', byTop: true };
  }
  // Bodyweight: best set's reps, then total reps.
  const r = now.maxReps - prev.maxReps;
  if (r) return { verdict: r > 0 ? 'up' : 'down', byReps: true };
  const t = now.totalReps - prev.totalReps;
  return { verdict: t > 0 ? 'up' : t < 0 ? 'down' : 'same', byReps: true };
}

export function compareWorkout(workout, allWorkouts) {
  const earlier = allWorkouts.filter(w => w.date < workout.date).sort((a, b) => b.date.localeCompare(a.date));
  const exercises = workout.exercises.map(ex => {
    const k = key(ex.name);
    const now = summarize(ex.sets);
    const counted = e => key(e.name) === k && !e.excluded;
    const last = earlier.find(w => w.exercises.some(counted));
    const prev = last ? summarize(last.exercises.filter(counted).flatMap(e => e.sets)) : null;
    if (ex.excluded) return { name: ex.name, verdict: 'excluded', reason: ex.excluded, now, prev, lastDate: last?.date };
    if (!last) return { name: ex.name, verdict: 'new', now };
    let priorBest = null;
    for (const w of earlier) {
      for (const e of w.exercises) {
        if (!counted(e)) continue;
        for (const s of e.sets) { const v = e1rm(s.weight, s.reps); if (v != null && (priorBest == null || v > priorBest)) priorBest = v; }
      }
    }
    return { name: ex.name, lastDate: last.date, now, prev, priorBest, ...judge(now, prev, priorBest) };
  });
  const count = v => exercises.filter(e => e.verdict === v).length;
  return {
    date: workout.date, exercises, up: count('up') + count('pr'), prs: count('pr'), down: count('down'),
    same: count('same'), fresh: count('new'), excluded: count('excluded'),
  };
}
