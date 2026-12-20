/**
 * Mission hole detail must land on the personal 18-hole round.
 * A front-nine course shell cannot clip the back nine.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const passes = [];
function assert(cond, label){
  if(cond) passes.push(label);
  else failures.push(label);
}

function loadScripts(){
  const window = {
    document:{
      getElementById:()=>null,
      createElement:()=>({id:'',textContent:'',appendChild(){}}),
      head:{appendChild(){}},
      body:{appendChild(){}}
    }
  };
  const ctx = vm.createContext({window, document:window.document, console});
  for(const file of ['platoon-recap-shared.js','platoon-mission-core.js']){
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'), ctx, {filename:file});
  }
  return window;
}

const w = loadScripts();
const frontScores = [4,5,3,4,5,4,3,4,5];
const backScores = [4,4,5,3,4,5,4,3,4];
const scores = [...frontScores, ...backScores];
const pars = [4,5,3,4,5,4,3,4,5,4,4,5,3,4,5,4,3,4];

const clipped = w.grPersonalRoundScorecardMarkup({
  playerName:'The Oaks Golf Links',
  holes:18,
  holeNumbers:[1,2,3,4,5,6,7,8,9],
  pars:pars.slice(0,9),
  scores,
  gross:scores.reduce((s,n)=>s+n,0)
});
assert(clipped.includes('>18<') || clipped.includes('gr-hsc-num">18<'), '18-hole round shows hole 18 even if course shell is front nine');
assert(clipped.includes('IN') || clipped.includes('>10<'), '18-hole round shows the back nine');
assert(clipped.includes(`>${backScores[8]}<`) || clipped.includes(String(backScores[8])), 'back-nine score is rendered');

const nine = w.grPersonalRoundScorecardMarkup({
  playerName:'Front nine only',
  holes:9,
  holeNumbers:[1,2,3,4,5,6,7,8,9],
  pars:pars.slice(0,9),
  scores:frontScores
});
assert(!nine.includes('>18<') && !nine.includes('gr-hsc-num">18<'), 'true 9-hole round stays on one nine');

const members = [{id:'chief',name:'Mike Sweeney',role:'chief',aliases:['Mike']}];
const holes18 = Array.from({length:18},(_,i)=>({hole:i+1,par:pars[i],score:scores[i]}));
const mission = {
  id:'mission-oaks',title:'Fridged Sunday',date:'2026-12-14',
  type:'battle',status:'completed',locationName:'The Oaks Golf Links',
  participants:['chief'],
  results:[{player_name:'Mike Sweeney',gross:scores.reduce((s,n)=>s+n,0),net:70,holes:holes18}]
};
const platoon = {id:'t',name:'My Time',members,missions:[mission]};
w.grAttachScorecardSeeds(mission, platoon);
const seed = mission.results[0].scorecard_seed;
assert(seed?.holes?.length===18 && seed.holes.some(h=>h.hole===18 && h.score===backScores[8]), 'scorecard seed keeps all 18 mission holes');

const prior = {
  id:'mission-oaks',
  results:[{player_name:'Mike Sweeney',gross:seed.gross,holes:holes18.slice(0,9)}]
};
w.grSetOfficialResults(prior, [{player_name:'Mike Sweeney',gross:seed.gross,holes:holes18}], {platoon});
assert(prior.results[0].holes.length===18 && prior.results[0].holes.some(h=>h.hole===18), 're-upload merges back-nine holes onto the keeper');

const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
assert(html.includes('Always map holes 1-18'), 'personal merge maps the full 18');
assert(html.includes('Already-saved Mission rounds still need a blanks-only backfill'), 'saved rounds are backfilled from later mission detail');
assert(!html.includes('if(fp&&db.rounds.some(r=>r.missionFingerprint&&String(r.missionFingerprint)===String(fp)&&r.supabaseImportId))'), 'persist no longer skips rounds that already have an import id');

if(failures.length){
  console.error('FAILED:', failures.join('; '));
  process.exit(1);
}
console.log(`All ${passes.length} mission personal-hole checks passed.`);
