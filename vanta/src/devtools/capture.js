// Starts with the browser so DevTools can show what happened before it opened:
// console output, uncaught errors, and VANTA's own background requests.
const MAX = 500;
const logs = [];
const subs = new Set();
let n = 0;

export const consoleLog = () => logs;
export const onLog = f => { subs.add(f); return () => subs.delete(f); };
const emit = () => subs.forEach(f => f());

export function push(level, args, extra = {}) {
  logs.push({ id: ++n, level, args, time: Date.now(), ...extra });
  if (logs.length > MAX) logs.splice(0, logs.length - MAX);
  emit();
}
export function clearLog() { logs.length = 0; push('info', ['%cConsole was cleared', 'color:#8a8790;font-style:italic'], { system: true }); }

let installed = false;
export function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => {
      orig(...args);
      try {
        const where = new Error().stack?.split('\n')[2]?.match(/\/([^/\s?]+\.(?:js|jsx))(?:\?[^:]*)?:(\d+)/);
        push(level, args, { src: where ? `${where[1]}:${where[2]}` : '' });
      } catch { /* never break the page */ }
    };
  }
  window.addEventListener('error', e => push('error', [`Uncaught ${e.error?.name || 'Error'}: ${e.message}`], { src: e.filename ? `${e.filename.split('/').pop()}:${e.lineno}` : '' }));
  window.addEventListener('unhandledrejection', e => push('error', [`Uncaught (in promise) ${e.reason?.message || e.reason}`]));

  // What the organization's extension says while nobody is looking.
  setTimeout(() => push('info', ['[guest-list] watching'], { src: 'guest-list.js:13' }), 1313);
  setTimeout(() => push('warn', ['[guest-list] guest has not arrived yet'], { src: 'guest-list.js:31' }), 13130);
}

// Requests DevTools lists beside the real ones the page made.
export const BOOT = Date.now();
export function stagedRequests(user, name) {
  return [
    {
      id: 'gl', name: 'guest-list.json', url: 'https://vanta.invalid/api/guest-list.json', method: 'GET', status: 200, type: 'fetch',
      initiator: 'guest-list.js:13', size: 1331, time: 313, start: 1313,
      reqHeaders: { accept: 'application/json', cookie: `guest=${user}; seat=13`, 'user-agent': navigator.userAgent },
      resHeaders: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-guest-list': 'expected', 'x-watched-by': 'guest-list' },
      body: JSON.stringify({
        event: 'THE INVITATION',
        host: '████████',
        updated: new Date(BOOT - 864e5).toISOString().slice(0, 10) + 'T03:13:00Z',
        guests: [
          { name, status: 'expected', arrived: false, seat: 13 },
          { name: '████', status: 'arrived', arrived: true, seat: 1 },
          { name: '████', status: 'arrived', arrived: true, seat: 2 },
        ],
        note: 'Doors open when everyone is here.',
      }, null, 2),
    },
    {
      id: 'beacon', name: `collect?e=tab_open&u=${user}`, url: `https://vanta.invalid/collect?e=tab_open&u=${user}`, method: 'POST', status: 204, type: 'ping',
      initiator: 'guest-list.js:47', size: 0, time: 41, start: 2048,
      reqHeaders: { 'content-type': 'text/plain', cookie: `guest=${user}; seat=13` }, resHeaders: { 'x-guest-list': 'noted' }, body: '',
    },
    {
      id: 'watch', name: 'watch', url: 'vanta://telemetry/watch', method: 'GET', status: null, type: 'eventsource',
      initiator: 'guest-list.js:13', size: 0, time: null, start: 1313, pending: true,
      reqHeaders: { accept: 'text/event-stream', 'last-event-id': '313' }, resHeaders: {}, body: '',
    },
  ];
}
