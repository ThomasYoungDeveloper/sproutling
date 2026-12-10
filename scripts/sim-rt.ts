import * as B from '../src/game/battle';
import { rtSimulate } from '../src/game/rt';
import { seededRng } from '../src/game/random';
import { xpForLevel } from '../src/game/scoring';
import { SPECIES } from '../src/game/species';
const rng = seededRng('sim');
const mk = (lv: number, i: number) => { const sp = SPECIES[Math.floor(rng() * SPECIES.length)]; return { id: 'x' + i + sp.id, speciesId: sp.id, nickname: sp.name, xp: xpForLevel(lv) + 5, shiny: false }; };
for (const lv of [3, 8, 15, 25]) {
  let secs: number[] = [], wins = 0, acts = 0;
  for (let k = 0; k < 60; k++) {
    const b = B.startBattle([0, 1, 2].map((i) => mk(lv, i)), [0, 1, 2].map((i) => mk(lv, i + 3)));
    const r = rtSimulate(b, rng);
    secs.push(r.seconds); if (r.state.b.over === 'win') wins++;
  }
  secs.sort((a, b) => a - b);
  console.log('lv', lv, 'median s', secs[30].toFixed(0), 'min', secs[0].toFixed(0), 'max', secs[59].toFixed(0), 'wins', wins);
}
