/**
 * Pomiar walki ze sprzątaczkami botem (krok 213, wątek „atak obrotowy”): `?floor=6&boss=1` z botem-partnerem.
 * Liczymy, ile razy sprzątaczki rozpoczęły atak każdego rodzaju, ile trafień dostali bohaterowie (P1 i bot) i za ile HP,
 * ile trwała walka oraz czy bossowie padli. P1 stoi przy bocie (obaj są celami), dolewamy im HP, żeby walka się nie urwała.
 *
 * Użycie:   npm run bench:sprzataczki -- [--heroes barbarian,archer,sorceress] [--seeds 2] [--spin 0,1] [--max-seconds 150]
 * Przeglądarka: SMOKE_CHROMIUM=<ścieżka> albo zainstalowany Chrome. Wymaga trybu dev (`window.__game`).
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};
const HEROES = opt('heroes', 'barbarian,archer,sorceress').split(',');
const SEEDS = Number(opt('seeds', 2));
const SPINS = opt('spin', '0,1').split(',');
const MAX_MS = Number(opt('max-seconds', 150)) * 1000;
const PORT = Number(opt('port', 5199));
const URL = `http://127.0.0.1:${PORT}/`;

const root = process.cwd();
const require = createRequire(join(root, 'package.json'));
const { chromium } = require('playwright-core');
const G = `window.__game.scene.getScenes(true).find((x) => x.dungeon && x.player)`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startServer() {
  const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(vite)) throw new Error('Brak node_modules — uruchom najpierw `npm install`.');
  const child = spawn(process.execPath, [vite, '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore', env: { ...process.env, BROWSER: 'none' } });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(URL)).ok) return child;
    } catch {
      // serwer jeszcze nie wstał
    }
    await sleep(500);
  }
  child.kill();
  throw new Error('Serwer dev nie wystartował.');
}

/** Wpina liczniki: plany ataków bossa (po rodzaju) i trafienia bohaterów (z rodzajem ostatniego ataku). */
const INSTRUMENT = `(async () => {
  const g = ${G};
  const { BossBrain } = await import('/src/ai/BossBrain.ts');
  const s = (window.__cb = { attacks: {}, hits: {}, dmg: {}, taken: 0, hitCount: 0, last: 'brak', bossDead: false, t0: g.time.now });
  const think = BossBrain.prototype.think;
  BossBrain.prototype.think = function (input) {
    const d = think.call(this, input);
    if (d.newAttack) {
      s.last = d.newAttack.kind;
      s.attacks[s.last] = (s.attacks[s.last] || 0) + 1;
    }
    return d;
  };
  for (const p of g.party.members) {
    const take = p.takeHit.bind(p);
    p.takeHit = (hit, now) => {
      const ok = take(hit, now);
      if (ok) {
        s.hits[s.last] = (s.hits[s.last] || 0) + 1;
        s.dmg[s.last] = (s.dmg[s.last] || 0) + hit.damage;
        s.taken += hit.damage;
        s.hitCount++;
      }
      return ok;
    };
  }
  g.events.on('postupdate', () => {
    s.now = g.time.now - s.t0;
    for (const p of g.party.members) if (p.health.value < p.health.max * 0.4) p.health.heal(p.health.max);
    const [a, b] = g.party.members;
    if (b) { a.setPosition(b.x + 28, b.y); a.body.updateFromGameObject(); }
  });
})()`;

async function runOne(browser, hero, seed, spin) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${URL}?hero=barbarian&seed=${seed}&floor=6&boss=1&bot=${hero}&spin=${spin}`);
  await page.waitForFunction(() => window.__game?.scene?.getScenes(true).some((s) => s.player && s.dungeon && s.party?.members.length === 2), null, { timeout: 30000 });
  await page.evaluate(INSTRUMENT);
  let end = null;
  for (let i = 0; ; i++) {
    await sleep(500);
    const st = await page.evaluate(`(() => { const g = ${G}; if (!g) return { gone: true }; const b = g.bossFight; return { now: g.time.now - window.__cb.t0, defeated: b.isDefeated, fighting: b.isFighting, status: b.getStatus?.() ?? null }; })()`);
    if (st.gone || st.defeated || st.now > MAX_MS) {
      end = st;
      break;
    }
  }
  const s = await page.evaluate('window.__cb');
  await page.close();
  return { ...s, ms: end.now ?? s.now, defeated: Boolean(end.defeated || end.gone), errors };
}

const server = await startServer();
const executablePath = process.env.SMOKE_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath, args: ['--no-sandbox'] } : { channel: 'chrome' });
const rows = [];
try {
  for (const spin of SPINS) {
    for (const hero of HEROES) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const r = await runOne(browser, hero, seed, spin);
        rows.push({ spin, hero, seed, ...r });
        process.stdout.write(`  spin=${spin} ${hero} seed ${seed}: ${(r.ms / 1000).toFixed(0)} s, ${r.defeated ? 'padły' : 'NIE padły'}, trafień ${r.hitCount} (−${r.taken} HP), ataki ${JSON.stringify(r.attacks)}, trafienia wg ataku ${JSON.stringify(r.hits)}${r.errors.length ? ' BŁĘDY: ' + r.errors.join('; ') : ''}\n`);
      }
    }
  }
} finally {
  await browser.close();
  server.kill();
}
console.log('\nspin | bohater | walka (s) | padły | trafień/walkę | HP/walkę | wir: ataków → trafień (HP) | HP na trafienie wiru');
for (const spin of SPINS) {
  for (const hero of HEROES) {
    const rs = rows.filter((r) => r.spin === spin && r.hero === hero);
    const avg = (f) => (rs.reduce((a, r) => a + f(r), 0) / rs.length).toFixed(1);
    const sp = (r, k) => r[k]['broom-spin'] ?? 0;
    const perHit = rs.reduce((a, r) => a + (r.dmg['broom-spin'] ?? 0), 0) / Math.max(1, rs.reduce((a, r) => a + (r.hits['broom-spin'] ?? 0), 0));
    console.log(`${spin} | ${hero} | ${avg((r) => r.ms / 1000)} | ${rs.filter((r) => r.defeated).length}/${rs.length} | ${avg((r) => r.hitCount)} | ${avg((r) => r.taken)} | ${avg((r) => sp(r, 'attacks'))} → ${avg((r) => sp(r, 'hits'))} (${avg((r) => sp(r, 'dmg'))}) | ${perHit.toFixed(1)}`);
  }
}
