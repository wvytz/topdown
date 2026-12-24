import { InputTrace } from '@/systems/InputTrace';
import { inputProbe } from '@/systems/inputProbe';

/** Czy adres prosi o nakładkę diagnostyki wejścia (`?input=1`). */
export function inputOverlayWanted(search: string): boolean {
  return new URLSearchParams(search).get('input') === '1';
}

/**
 * Nakładka `?input=1` (krok 209): pokazuje, co przeglądarka dostaje z klawiatury (surowe keydown/keyup), co gra z tego
 * rozumie (kierunek ruchu, wciśnięcia Spacji) ile px miał ostatni dash i gdzie jest kursor. Do rozstrzygnięcia, czy „zamrożenie” przy
 * wielu klawiszach to błąd gry, czy klawiatura (ghosting: sprzęt nie rozróżnia np. 3 strzałek + Spacji — wtedy
 * ostatni klawisz w ogóle się tu nie pojawi). Zdarzenia tylko czytamy, niczego nie blokujemy.
 */
export function installInputOverlay(): void {
  const trace = new InputTrace();
  const options: AddEventListenerOptions = { capture: true, passive: true };
  window.addEventListener('keydown', (e) => trace.down(e.code, e.timeStamp, e.repeat), options);
  window.addEventListener('keyup', (e) => trace.up(e.code, e.timeStamp), options);
  window.addEventListener('blur', () => trace.blur(performance.now()), options);

  // Kursor: touchpad bywa wyciszany przez system na chwilę po pisaniu — wtedy celowanie stoi w miejscu.
  let pointer = { x: 0, y: 0, at: performance.now() };
  window.addEventListener('pointermove', (e) => (pointer = { x: Math.round(e.clientX), y: Math.round(e.clientY), at: e.timeStamp }), options);

  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, {
    position: 'fixed',
    right: '4px',
    top: '4px',
    zIndex: '50',
    padding: '4px 8px',
    background: 'rgba(0,0,0,0.7)',
    color: '#c8e6f5',
    font: '11px/1.35 monospace',
    pointerEvents: 'none',
    whiteSpace: 'pre',
  });
  document.body.appendChild(box);

  let lastPresses = 0;
  let pressFlashUntil = 0;
  window.setInterval(() => {
    const now = performance.now();
    if (inputProbe.dashPresses !== lastPresses) {
      lastPresses = inputProbe.dashPresses;
      pressFlashUntil = now + 400;
    }
    const held = trace.held();
    const log = trace.log()
      .slice()
      .reverse()
      .map((e) => `${String(e.at).padStart(6)} ms ${e.kind === 'down' ? '↓' : e.kind === 'up' ? '↑' : '·'} ${e.code}${e.repeat ? ' (powt.)' : ''}  [${e.heldAfter}]`)
      .join('\n');
    const move = inputProbe.move;
    box.textContent =
      `WEJŚCIE (?input=1)\n` +
      `przeglądarka widzi: ${held.length > 0 ? held.join(' + ') : '—'}\n` +
      `rekord naraz: ${trace.record()}\n` +
      `gra rozumie ruch: x ${move.x}  y ${move.y}\n` +
      `Spacja przyjęta: ${inputProbe.dashPresses}${now < pressFlashUntil ? '  ◄ TERAZ' : ''}   dashy ruszyło: ${inputProbe.dashesStarted}\n` +
      `kursor: ${pointer.x},${pointer.y}  ostatni ruch ${Math.round(now - pointer.at)} ms temu\n` +
      `zawieszone klawisze puszczone przez grę: ${inputProbe.releasedStale}\n` +
      `ostatni dash: ${inputProbe.lastDashPx.toFixed(1)} px (nominalnie ${inputProbe.nominalDashPx.toFixed(1)})\n` +
      `— ostatnie zdarzenia —\n${log}`;
  }, 80);
}
