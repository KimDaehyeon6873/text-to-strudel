import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFullApp, loadMusicEngine } from './helpers/load-app.mjs';

const { api, context } = loadMusicEngine();
const genres = ['edm', 'jazz', 'classical', 'blues', 'ambient', 'lofi', 'world', 'random', 'fusion:jazz+edm'];
const zero = { harmony: 0, melody: 0, groove: 0, arrangement: 0 };

// Expand the flat, weighted eighth-note bars to inspect occupied time,
// including sustains rather than just note attacks.
function slots(pattern) {
  return [...pattern.matchAll(/\[([^\]]+)\]/g)].map((bar) =>
    bar[1].split(' ').flatMap((token) => {
      const [value, duration = '1'] = token.split('@');
      assert.match(value, /^(?:-?\d+|~)$/);
      return Array(Number(duration)).fill(value);
    }));
}

// The same sung figure can require different indices over new chords.
function rhythm(pattern) {
  return [...pattern.matchAll(/\[([^\]]+)\]/g)].map(bar => bar[1].replace(/(^| )-?\d+/g, '$1x'));
}

test('phrases retain eight eighth-note slots and answers fit entirely within lead rests', () => {
  for (const genre of genres) {
    for (const prompt of ['고요 평온 잠 숨 잔잔 느린', '불꽃처럼 달려가는 여름밤의 폭풍과 빛', 'a quiet city, waking up']) {
      for (let melody = 0; melody < 6; melody++) {
        const plan = api.createCompositionPlan(prompt, genre, { ...zero, melody });
        const lead = slots(plan.phrase.lead);
        const counter = slots(plan.phrase.counter);
        assert.equal(lead.length, plan.form.length);
        assert.equal(counter.length, lead.length);
        const pulse = rhythm(plan.phrase.lead);
        assert.equal(pulse[0], pulse[2], `${genre}: the opening rhythm must return`);
        lead.forEach((bar, index) => {
          assert.equal(bar.length, 8, `${genre}/bar ${index}: lead meter`);
          assert.equal(counter[index].length, 8, `${genre}/bar ${index}: answer meter`);
          counter[index].forEach((note, step) => {
            if (note !== '~') assert.equal(bar[step], '~', `${genre}/bar ${index}/step ${step}: overlapping voices`);
          });
          if (index % 4 === 3) assert.deepEqual(bar.slice(-2), ['~', '~'], `${genre}: phrase ending must breathe`);
        });
      }
    }
  }
});

test('the bridge changes harmony, the first two chords return and each phrase ends on a chord tone', () => {
  for (const genre of genres) {
    for (let take = 0; take < 12; take++) {
      const plan = api.createCompositionPlan('밤, 바람. A new day', genre,
        { harmony: take, melody: take, groove: take, arrangement: take });
      const { degrees, symbols } = plan.harmony;
      if (plan.harmonyGenre !== 'classical' && plan.harmonyGenre !== 'blues') {
        assert.equal(symbols.length, 16);
        assert.notDeepEqual(symbols.slice(8, 12), symbols.slice(0, 4));
        assert.deepEqual(symbols.slice(12, 14), symbols.slice(0, 2));
      }
      slots(plan.phrase.lead).forEach((bar, i) => {
        if (i % 4 !== 3) return;
        const last = Number(bar.filter(step => step !== '~').at(-1));
        const row = context.melodyChoices(plan.key, degrees[i % degrees.length], plan.harmonyGenre);
        const landing = row.find(choice => choice.index === last);
        assert.ok(landing?.chord, `${genre}/take ${take}/bar ${i + 1}: must resolve to the chord`);
      });
    }
  }
});

test('complexity increases rhythmic detail while preserving the motif and phrase ending', () => {
  const analysis = { energy: .6, complexity: 0 };
  const make = a => context.generateChordAwarePhrase(() => .5, 8, a, 0, 'edm',
    api.decodeText('a quiet city, waking up'), 'C', api.HARMONY_PROFILES.edm[0].degrees);
  const simple = make(analysis);
  const ornate = make({ ...analysis, complexity: 1 });
  assert.notEqual(ornate.lead, simple.lead);
  assert.deepEqual(ornate.motif, simple.motif);
  assert.equal(rhythm(ornate.lead)[0], rhythm(ornate.lead)[2]);
  const attacks = pattern => pattern.slice(2, pattern.indexOf(']')).split(' ').filter(token => !token.startsWith('~')).length;
  assert.ok(attacks(ornate.lead) > attacks(simple.lead), 'measure attacks separately from note duration');
  assert.equal(rhythm(ornate.lead)[3], rhythm(simple.lead)[3]);
});

test('arrangement effects preserve composed melody timing and harmonic pitches', () => {
  for (const genre of genres) {
    for (let arrangement = 0; arrangement < 12; arrangement++) {
      const plan = api.createCompositionPlan('비 내리는 새벽, 혼자 남은 불빛', genre, { ...zero, arrangement });
      const lead = context.getLayerBlock(api.renderCompositionPlan(plan), 'lead');
      assert.doesNotMatch(lead, /\.rev\(|\.fast\(|\.off\(|\.jux\(|\.degradeBy\(/);
      // Small detuning for the EDM synthesizer is timbral, not a new melody.
      assert.doesNotMatch(lead, /\.add\((?:[1-9]|-)/);
    }
  }
});

test('swing and straightening apply across the ensemble and survive focused variations', () => {
  const ctx = loadFullApp();
  for (const genre of genres) {
    ctx.resetVariationState();
    let code = ctx.generateCode('불꽃처럼 달려가는 여름밤의 폭풍과 빛', genre, zero);
    code = ctx.algoRefine(code, 'straighten');
    assert.doesNotMatch(code, /\.swing\(/);
    ctx.advanceVariation('arrangement');
    code = ctx.generateFocusedVariationCode('arrangement', code);
    assert.doesNotMatch(code, /\.swing\(/, `${genre}: arrangement must preserve straight timing`);
    code = ctx.algoRefine(code, 'add swing');
    ctx.advanceVariation('groove');
    code = ctx.generateFocusedVariationCode('groove', code);
    ctx.advanceVariation('arrangement');
    code = ctx.generateFocusedVariationCode('arrangement', code);
    for (const role of ctx.MUSIC_LAYER_NAMES) {
      const block = ctx.getLayerBlock(code, role);
      if (!block) continue;
      assert.equal((block.match(/\.swing\(4\)/g) || []).length, role === 'texture' ? 0 : 1, `${genre}/${role}`);
    }
    assert.equal(ctx.canRefineDirection(code, 'add swing'), false);
  }
});

test('new groove preserves drum mixer gain and effects while changing the voices', () => {
  const ctx = loadFullApp();
  for (const genre of ['edm', 'jazz', 'blues', 'lofi', 'world']) {
    ctx.resetVariationState();
    let code = ctx.generateCode('붉은 사막을 건너는 밤의 행렬', genre, zero);
    code = ctx.algoRefine(code, 'quieter');
    code = ctx.transformLayerBlock(code, 'drums', (block) => block + '\n.room(.19)\n// personal drum polish');
    const before = ctx.getLayerBlock(code, 'drums');
    ctx.advanceVariation('groove');
    code = ctx.generateFocusedVariationCode('groove', code);
    const after = ctx.getLayerBlock(code, 'drums');
    assert.notEqual(after, before);
    const withoutVoices = (block) => block.replace(/\$: stack\(\n[\s\S]*?\n\)/, '');
    assert.equal(withoutVoices(after), withoutVoices(before));
  }
});

test('octave controls still update both melody registers after rhythm-first rendering', () => {
  const ctx = loadFullApp();
  const code = ctx.generateCode('비 내리는 새벽, 혼자 남은 불빛', 'ambient', zero);
  const raised = ctx.algoRefine(code, 'higher');
  for (const role of ['lead', 'accent']) {
    const before = ctx.getLayerBlock(code, role).match(/\.anchor\("([a-g](?:#|b)?)(\d)"\)/);
    const after = ctx.getLayerBlock(raised, role).match(/\.anchor\("([a-g](?:#|b)?)(\d)"\)/);
    assert.ok(before && after, `${role}: missing anchored phrase`);
    assert.equal(after[1], before[1]);
    assert.equal(Number(after[2]), Number(before[2]) + 1);
  }
});

function expandMask(pattern) {
  return pattern.slice(1, -1).split(' ').flatMap(token => {
    const [value, duration = 1] = token.split('@');
    return Array(Number(duration)).fill(Number(value));
  });
}

test('each take opens on the hook, drops the rhythm section and brings back the hook with a full ensemble', () => {
  for (const genre of genres) {
    for (let take = 0; take < 8; take++) {
      const plan = api.createCompositionPlan('가로등 아래, 042 — night', genre, {
        harmony: take, melody: take, groove: take, arrangement: take,
      });
      const {length, masks, dynamics} = plan.form;
      const half = length / 2, reprise = half + 4;
      const lead = slots(plan.phrase.lead);
      const levels = dynamics.slice(1, -1).split(' ').map(Number);
      assert.equal(levels.length, length);
      assert.equal(expandMask(masks.lead)[0], 1);
      if (length === 24) {
        assert.equal(rhythm(plan.phrase.lead)[reprise], rhythm(plan.phrase.lead)[0]);
        assert.equal(plan.harmony.degrees[reprise % 12][0], 5, 'blues answers on IV');
      } else {
        assert.deepEqual(lead[reprise], lead[0]);
        const chords = plan.harmony.symbols;
        assert.equal(chords[reprise % chords.length], chords[0]);
      }
      assert.notDeepEqual(lead.slice(half), lead.slice(0, half));
      assert.notDeepEqual(lead[half], lead[half + 1]);
      for (const role of ['drums', 'bass', 'percussion']) {
        assert.deepEqual(expandMask(masks[role]).slice(half, half + 2), [0, 0]);
      }
      for (const role of ['lead', 'accent', 'bass', 'drums']) {
        assert.equal(expandMask(masks[role])[reprise], 1);
      }
      assert.ok(levels[half + 1] < levels[half + 2] && levels[half + 2] < levels[half + 3]);
      assert.ok(levels[half + 3] < levels[reprise] && levels[reprise] > levels.at(-1));
      if (!plan.drums) continue;
      for (const pattern of Object.values(plan.drums)) {
        const bars = [...pattern.matchAll(/\[([^\]]+)\]/g)].map(bar => bar[1].split(' '));
        assert.equal(bars.length, length);
        assert.ok(bars.every(bar => bar.length === 16));
      }
      assert.notDeepEqual(slots(plan.bassPattern).slice(0, half), slots(plan.bassPattern).slice(half));
    }
  }
});

test('changing the arrangement keeps unison with the synth and leaves mixer edits in place', () => {
  const ctx = loadFullApp();
  let code = ctx.algoRefine(ctx.generateCode('midnight rain', 'edm', zero), 'quieter');
  const gain = ctx.getLayerBlock(code, 'lead').match(/\.gain\([.\d]+\)/)[0];
  const leads = new Set(), chords = new Set();
  for (let i = 0; i < 10; i++) {
    ctx.advanceVariation('arrangement');
    code = ctx.generateFocusedVariationCode('arrangement', code);
    const block = ctx.getLayerBlock(code, 'lead');
    const sound = ctx.lastCompositionPlan.sounds.lead;
    leads.add(sound);
    const pad = ctx.lastCompositionPlan.sounds.chord;
    chords.add(pad);
    assert.equal(ctx.getLayerBlock(code, 'harmony').includes('.unison('), pad === 'supersaw');
    assert.ok(block.includes(`.s("${sound}")`));
    assert.equal(block.includes('.lpenv('), sound === 'piano', 'the piano envelope should follow the instrument');
    assert.ok(block.includes(gain));
  }
  assert.ok(leads.size > 1 && chords.size > 1);
});

test('acoustic leads use a stereo piano with brighter attacks on stronger beats', () => {
  for (const config of Object.values(context.GENRES)) {
    const ensembles = config.sounds ?? config.subgenres.flatMap(sub => sub.sounds);
    for (const sounds of ensembles) {
      for (const sound of Object.values(sounds)) assert.doesNotMatch(sound, /^gm_piano\b/);
    }
  }
  const plan = api.createCompositionPlan('고요한 호수 위로 달이 떠오른다', 'classical', zero);
  assert.equal(plan.sounds.lead, 'piano');
  const [velocity, brightness] = [...plan.leadTechnique.matchAll(/(?:velocity|lpenv)\("([^"]+)"\)/g)]
    .map(match => match[1].split(' ').map(Number));
  assert.equal(velocity.length, 8);
  assert.equal(brightness.length, velocity.length);
  for (let i = 0; i < velocity.length; i++) {
    for (let j = 0; j < i; j++) {
      if (velocity[i] > velocity[j]) assert.ok(brightness[i] > brightness[j]);
      if (velocity[i] < velocity[j]) assert.ok(brightness[i] < brightness[j]);
    }
  }
});

test('density edits alter the Euclidean comping inside a section without rewriting the hook', () => {
  const ctx = loadFullApp();
  const code = ctx.generateCode('midnight rain', 'edm', zero);
  const dense = ctx.algoRefine(code, 'denser');
  assert.notEqual(ctx.getLayerBlock(dense, 'harmony'), ctx.getLayerBlock(code, 'harmony'));
  assert.equal(ctx.getLayerBlock(dense, 'lead'), ctx.getLayerBlock(code, 'lead'));
  assert.equal(ctx.algoRefine(dense, 'sparser'), code);
});
