// Node 22+ and Chrome. Visits the same public profiles a browser user would.
// Example: node scripts/refresh-achievement-profiles.cjs https://emeraldblitz.com
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const args = process.argv.slice(2);
const skipGuests = args.includes('--skip-guests');
const fresh = args.includes('--fresh');
const [target, maxProfiles] = args.filter((arg) => arg !== '--skip-guests' && arg !== '--fresh');
const limit = maxProfiles ? Number(maxProfiles) : Infinity;
const throttleMs = 400;
const reportPath = '/api/updates/achievements';

async function waitFor(check, timeoutMs, message) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await check();
    if (result != null) return result;
    await delay(150);
  }
  throw new Error(message);
}

function connect(url, onEvent) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) {
      onEvent(message);
      return;
    }
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    if (message.error) call.reject(new Error(message.error.message));
    else call.resolve(message.result);
  });
  socket.addEventListener('close', () => {
    for (const { reject } of pending.values()) reject(new Error('Chrome disconnected'));
    pending.clear();
  });
  return {
    close: () => socket.close(),
    async send(method, params = {}) {
      await ready;
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

async function main() {
  assert(target && (limit === Infinity || (Number.isInteger(limit) && limit > 0)),
    'Usage: node scripts/refresh-achievement-profiles.cjs <site-origin> [max-profiles] [--skip-guests] [--fresh]');
  const origin = new URL(target).origin;
  const accountScope = skipGuests ? '-registered' : '';
  const checkpoint = path.join(os.tmpdir(), `blitz-achievements-${encodeURIComponent(origin)}${accountScope}.json`);
  const done = new Set(fresh ? [] : JSON.parse(await fs.readFile(checkpoint, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return '[]';
  })));
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'blitz-profile-refresh-'));
  const browser = spawn(chrome, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', `--user-data-dir=${temp}`, 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  let client;

  try {
    const port = await waitFor(async () =>
      (await fs.readFile(path.join(temp, 'DevToolsActivePort'), 'utf8').catch(() => ''))
        .split('\n')[0].trim() || null,
    15_000, 'Chrome did not start');
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = pages.find((entry) => entry.type === 'page');
    const reporting = new Map();
    let active;
    client = connect(page.webSocketDebuggerUrl, ({ method, params }) => {
      if (method === 'Network.requestWillBeSent' && params.request.method === 'POST' &&
          params.request.url === origin + reportPath && params.request.postData) {
        const userId = JSON.parse(params.request.postData).user_id;
        if (active?.userId === userId) reporting.set(params.requestId, active);
      }
      if (method === 'Network.responseReceived' || method === 'Network.loadingFailed') {
        const attempt = reporting.get(params.requestId);
        if (!attempt) return;
        reporting.delete(params.requestId);
        attempt.status = params.response?.status ?? 0;
      }
    });

    const evaluate = async (expression) => {
      const result = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    await client.send('Network.enable', { maxPostDataSize: 100_000 });
    await client.send('Page.navigate', { url: `${origin}/Stats/PlayerProfiles` });
    await waitFor(async () =>
      await evaluate(`location.origin === ${JSON.stringify(origin)} && Boolean(document.querySelector('.stats-tab-bar'))`) || null,
    30_000, 'The Player Profiles page did not load');
    const players = await evaluate(`(async () => {
      const response = await fetch('/api/stats');
      if (!response.ok) throw new Error('Player directory HTTP ' + response.status);
      const { players, teams } = await response.json();
      const races = new Map();
      for (const team of teams) {
        const id = team.user_id ?? team.guest_id;
        if (id) races.set(id, (races.get(id) ?? 0) + 1);
      }
      return players.filter(player => !player.linked_user_id && (!${skipGuests} || !player.is_guest))
        .sort((a, b) => (races.get(b.user_id) ?? 0) - (races.get(a.user_id) ?? 0))
        .map(player => ({ id: player.user_id, name: player.global_name || player.user_name || player.user_id }));
    })()`);
    const remaining = players.filter((player) => !done.has(player.id));
    console.log(`${players.length} ${skipGuests ? 'registered ' : ''}profiles at ${origin}; ${players.length - remaining.length} already verified.`);
    let visited = 0;
    let failures = 0;
    for (const player of remaining.slice(0, limit)) {
      active = { userId: player.id };
      const route = `/Stats/PlayerProfiles/${encodeURIComponent(player.name)}?userId=${encodeURIComponent(player.id)}`;
      try {
        await evaluate(`(() => {
          history.pushState(history.state, '', ${JSON.stringify(route)});
          dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
        })()`);
        const status = await waitFor(() => active.status, 25_000, 'No achievement snapshot was posted');
        if (status < 200 || status >= 300) {
          throw new Error(`Achievement snapshot HTTP ${status}`);
        }
        done.add(player.id);
        await fs.writeFile(checkpoint, JSON.stringify([...done]));
      } catch (error) {
        failures += 1;
        console.error(`${player.id}: ${error.message}`);
        if (failures >= 3 || active.status === 429 || active.status >= 500) throw error;
      }
      visited += 1;
      if (visited % 25 === 0) console.log(`Visited ${visited}; verified ${done.size} so far.`);
      await delay(throttleMs);
    }
    console.log(`Verified ${players.length - players.filter((player) => !done.has(player.id)).length} of ${players.length} profiles.`);
    if (failures > 0) process.exitCode = 1;
  } finally {
    client?.close();
    browser.kill();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
