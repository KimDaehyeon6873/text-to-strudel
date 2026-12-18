// Record the real pinned Strudel/Web Audio graph before destination clipping.
// Local QA only; no recording code is shipped in the application.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { loadMusicEngine } from '../test/helpers/load-app.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const output = option('--out', '/tmp/text-to-strudel-audio');
const url = option('--url', 'http://127.0.0.1:4173/index.html');
const baselinePath = option('--baseline', null);
const corpus = {
  edm: '햇살이 번지는 여름 바람',
  jazz: '비 내리는 새벽, 혼자 남은 불빛',
  classical: '고요한 호수 위로 달이 떠오른다',
  blues: '돌아갈 수 없는 오래된 길',
  ambient: '구름 사이로 숨이 천천히 열린다',
  lofi: '낡은 사진과 따뜻한 커피',
  world: '붉은 사막을 건너는 밤의 행렬',
};
const genres = option('--genres', args.includes('--corpus') ? Object.keys(corpus).join(',') : 'edm,ambient').split(',');
const take = Number(option('--take', 0));
if (!Number.isSafeInteger(take) || take < 0) throw new Error('Expected a non-negative integer for --take');
for (const genre of genres) {
  const parts = genre.startsWith('fusion:') ? genre.slice(7).split('+') : [genre];
  if (!['random', 'fusion'].includes(genre) && !parts.every(part => Object.hasOwn(corpus, part))) {
    throw new Error('Unknown genre ' + genre);
  }
}
const engines = {candidate: loadMusicEngine().api};
if (baselinePath) {
  const baseline = loadMusicEngine();
  const source = fs.readFileSync(baselinePath, 'utf8');
  vm.runInContext(source.slice(0, source.indexOf('// ---- Music Engine End ----')), baseline.context);
  engines.baseline = baseline.context.__TTS_MUSIC_TEST__;
}
fs.mkdirSync(output, {recursive: true});
const browser = await chromium.launch({args: ['--autoplay-policy=no-user-gesture-required']});

async function record(version, genre) {
  const api = engines[version];
  const input = option('--input', (args.includes('--corpus') && corpus[genre]) || 'q7X-2049 / 🪐 / 바람... 314159');
  const plan = api.createCompositionPlan(input, genre, {harmony: take, melody: take, groove: take, arrangement: take});
  const code = api.renderCompositionPlan(plan);
  const page = await browser.newPage();
  const errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    const graphs = [];
    window.__audioQA = {graphs, recording: false};
    AudioNode.prototype.connect = function(destination, ...args) {
      if (destination === this.context.destination) {
        let graph = graphs.find(graph => graph.context === this.context);
        if (!graph) {
          const context = this.context;
          const input = context.createGain();
          const processor = context.createScriptProcessor(4096, 2, 1);
          graph = {context, input, processor, left: [], right: []};
          const target = graph;
          processor.onaudioprocess = event => {
            if (!window.__audioQA.recording) return;
            target.left.push(event.inputBuffer.getChannelData(0).slice());
            target.right.push(event.inputBuffer.getChannelData(1).slice());
          };
          connect.call(input, processor);
          connect.call(processor, context.destination); // silent output keeps the tap running
          graphs.push(graph);
        }
        connect.call(this, graph.input, ...args);
      }
      return connect.call(this, destination, ...args);
    };
  });
  try {
    await page.goto(url);
    const frame = page.frame({url: /strudel-host\.html/});
    await frame.waitForFunction(() => Boolean(document.getElementById('strudelEditor')?.editor));
    // Direct evaluation bypasses the host's audio unlock and worklet setup.
    // Warm every instrument, including ones first heard late in the form.
    const missing = await frame.evaluate(async ({code, length}) => {
      const editor = document.getElementById('strudelEditor').editor;
      const context = getAudioContext();
      await Promise.all([context.resume(), initAudio()]);
      editor.setCode(code);
      await editor.evaluate(false);
      if (editor.repl.state.evalError) throw editor.repl.state.evalError;
      const sounds = new Map();
      const keys = [];
      for (const {value} of editor.repl.state.pattern.queryArc(0, length)) {
        const name = value.bank ? value.bank + '_' + value.s : value.s;
        if (name === 'piano') keys.push(value);
        sounds.set(name, value);
      }
      // Registry loading is independent of editor readiness. Wait for this
      // score's kit and piano, then report any missing instruments by name.
      const kit = [...sounds.values()].find(v => v.bank)?.bank;
      const pending = () => (kit && !getSound(kit + '_bd')) || (keys.length && !getSound('piano'));
      for (let i = 0; i < 80 && pending(); i++) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      const missing = [];
      await Promise.all([...sounds].map(async ([name, value]) => {
        if (!getSound(name)) return missing.push(name);
        if (name === 'piano') {
          const samples = getSound(name).data.samples;
          const pitches = new Map(keys.map(v => [getSampleInfo(v, samples).url, v]));
          await Promise.all([...pitches.values()].map(v => getSampleBuffer(v, samples)));
          return;
        }
        const {s, bank, note, n} = value;
        await superdough({s, bank, note, n, gain: 0}, context.currentTime + .1, .1);
      }));
      return missing;
    }, {code, length: plan.form.length});
    if (missing.length) console.warn(`${version}-${genre}: missing instruments ${missing.join(', ')}`);
    await page.waitForTimeout(500);
    const seconds = plan.form.length * 240 / plan.tempo + 2;
    const audio = await frame.evaluate(async seconds => {
      const editor = document.getElementById('strudelEditor').editor;
      await editor.stop();
      window.__audioQA.recording = true;
      await editor.evaluate(true);
      await new Promise(resolve => setTimeout(resolve, seconds * 1000));
      window.__audioQA.recording = false;
      await editor.stop();
      const graph = window.__audioQA.graphs.find(graph => graph.left.length);
      if (!graph) throw new Error('No Web Audio samples captured');
      const frames = graph.left.reduce((sum, chunk) => sum + chunk.length, 0);
      const interleaved = new Float32Array(frames * 2);
      let offset = 0;
      graph.left.forEach((left, index) => {
        const right = graph.right[index];
        for (let i = 0; i < left.length; i++) {
          interleaved[offset++] = left[i]; interleaved[offset++] = right[i];
        }
      });
      const blob = new Blob([interleaved.buffer]);
      const data = await new Promise(resolve => {
        const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob);
      });
      return {data, sampleRate: graph.context.sampleRate, frames, error: String(editor.repl.state.evalError || editor.repl.state.schedulerError || '')};
    }, seconds);
    if (audio.error) throw new Error(audio.error);
    const samples = Buffer.from(audio.data.split(',')[1], 'base64');
    const header = Buffer.alloc(44);
    header.write('RIFF', 0); header.writeUInt32LE(36 + samples.length, 4); header.write('WAVEfmt ', 8);
    header.writeUInt32LE(16, 16); header.writeUInt16LE(3, 20); header.writeUInt16LE(2, 22);
    header.writeUInt32LE(audio.sampleRate, 24); header.writeUInt32LE(audio.sampleRate * 8, 28);
    header.writeUInt16LE(8, 32); header.writeUInt16LE(32, 34); header.write('data', 36); header.writeUInt32LE(samples.length, 40);
    const name = `${version}-${genre.replace(':', '-')}${take ? '-take' + take : ''}`;
    fs.writeFileSync(path.join(output, name + '.wav'), Buffer.concat([header, samples]));
    fs.writeFileSync(path.join(output, name + '.strudel'), code + '\n');
    const metadata = {
      input, genre, take, version, missing, tempo: plan.tempo, bars: plan.form.length,
      seconds, frames: audio.frames, sampleRate: audio.sampleRate,
      scoreSha256: createHash('sha256').update(code).digest('hex'), consoleErrors: [...new Set(errors)],
    };
    fs.writeFileSync(path.join(output, name + '.json'), JSON.stringify(metadata, null, 2) + '\n');
    console.log(`${name}: captured ${(audio.frames / audio.sampleRate).toFixed(1)}s; ${errors.length} console errors`);
    if (version === 'candidate' && (missing.length || errors.length)) process.exitCode = 1;
  } finally { await page.close(); }
}

try {
  for (const genre of genres) {
    await Promise.all(Object.keys(engines).map(version => record(version, genre)));
  }
} finally { await browser.close(); }
