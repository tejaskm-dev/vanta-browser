// What's on VANTA's disk the first time it boots. This is story content: rewrite
// it freely. Text files are strings; big binaries only carry a size.
const D = 864e5;
const t = (daysAgo, h = 12, m = 0) => { const d = new Date(Date.now() - daysAgo * D); d.setHours(h, m, 0, 0); return d.getTime(); };

const stamp = (ms, sec = 0) => { const d = new Date(ms + sec * 1000); return `${d.toLocaleString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2, ' ')} ${d.toTimeString().slice(0, 8)}`; };

const dir = (children = {}, mtime = t(9), extra = {}) => ({ type: 'dir', children, mtime, mode: 'drwxr-xr-x', owner: 'root', ...extra });
const file = (content, mtime = t(9), extra = {}) => ({ type: 'file', content, mtime, mode: '-rw-r--r--', owner: 'root', ...extra });
const bin = (size, mtime = t(30)) => ({ type: 'file', content: '', size, mtime, mode: '-rwxr-xr-x', owner: 'root', binary: true });

const WALLPAPER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#0b0b0d"/><polygon points="0,0 820,0 560,1080 0,1080" fill="#c8102e"/><polygon points="840,0 900,0 640,1080 580,1080" fill="#c8102e"/><g fill="#000" opacity=".35"><circle cx="120" cy="860" r="5"/><circle cx="150" cy="860" r="5"/><circle cx="180" cy="860" r="5"/><circle cx="135" cy="890" r="5"/><circle cx="165" cy="890" r="5"/><circle cx="195" cy="890" r="5"/></g><polygon points="1240,380 1340,380 1400,560 1460,380 1560,380 1400,760" fill="#f2f0eb"/><polygon points="1260,400 1360,400 1420,580 1480,400 1580,400 1420,780" fill="#c8102e" opacity=".6"/></svg>`;

const CARD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="#e8e3d8"/><rect x="140" y="110" width="920" height="580" fill="#0b0b0d"/><rect x="164" y="134" width="872" height="532" fill="none" stroke="#f2f0eb" stroke-width="4"/><polygon points="530,250 575,250 600,330 625,250 670,250 600,430" fill="#c8102e"/><text x="600" y="520" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="54" fill="#f2f0eb">Admit one</text><rect x="420" y="556" width="360" height="4" fill="#c8102e"/><circle cx="980" cy="640" r="58" fill="#8e0a20"/><circle cx="980" cy="640" r="40" fill="none" stroke="#5e0615" stroke-width="6"/></svg>`;

// Files that came after the first disks were made. fs.js adds them to older
// disks once (see upgrade there); bump DISK_REV when adding more.
export const DISK_REV = 2;
const pad = n => String(n).padStart(2, '0');
const ymd = ms => { const d = new Date(ms); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
export const recording = () => `VID_${ymd(t(1, 3, 13))}_031300.mp4`;
export const MEDIA = user => ({
  [`/home/${user}/Documents/BOO-26-certificate.pdf`]: { size: 11494, src: 'boo26-certificate.pdf' },
  [`/home/${user}/Videos/${recording()}`]: { size: 1373376, src: 'seal.mp4|seal.webm', poster: 'seal-poster.jpg', mtime: t(1, 3, 13) },
});

export function buildDisk(user) {
  const home = (children) => dir(children, t(0, 3, 13), { owner: user });
  const mine = (content, mtime, extra = {}) => file(content, mtime, { owner: user, ...extra });
  const bash = [
    'ls', 'cd Documents', 'cat notes.txt', 'cd ..', 'sudo apt update', 'clear',
    'ls -la ~/.vanta', 'cat ~/.vanta/guests', 'history -c', 'exit',
  ].join('\n') + '\n';

  return dir({
    bin: { type: 'link', target: '/usr/bin', mtime: t(200), mode: 'lrwxrwxrwx', owner: 'root' },
    boot: dir({ 'vmlinuz': bin(14417920), 'initrd.img': bin(73400320) }, t(40)),
    dev: dir({ null: file(''), tty: file(''), random: file('') }, t(0)),
    etc: dir({
      hostname: file('vanta\n', t(9)),
      hosts: file('127.0.0.1\tlocalhost\n127.0.1.1\tvanta\n\n# The following line was not added by you.\n0.0.0.0\tvanta.invalid\n', t(1, 3, 13)),
      'os-release': file('PRETTY_NAME="VANTA OS 24.04 LTS"\nNAME="VANTA OS"\nVERSION_ID="24.04"\nVERSION="24.04 LTS (Nocturne)"\nID=vanta\nID_LIKE="ubuntu debian"\nHOME_URL="vanta://about"\n', t(30)),
      passwd: file(`root:x:0:0:root:/root:/bin/bash\ndaemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\n${user}:x:1000:1000:${user}:/home/${user}:/bin/bash\nguest-list:x:1313:1313:Guest List:/home/guest-list:/usr/sbin/nologin\n`, t(1, 3, 13)),
      group: file(`root:x:0:\nsudo:x:27:\n${user}:x:1000:\nguests:x:1313:${user}\n`, t(1, 3, 13)),
      shadow: file('', t(1, 3, 13), { mode: '-rw-r-----' }),
      motd: file('Welcome to VANTA OS 24.04 LTS.\n\nThis machine is managed by your organization.\n', t(9)),
      timezone: file('Asia/Kolkata\n', t(30)),
      'lsb-release': file('DISTRIB_ID=VANTA\nDISTRIB_RELEASE=24.04\nDISTRIB_CODENAME=nocturne\nDISTRIB_DESCRIPTION="VANTA OS 24.04 LTS"\n', t(30)),
      apt: dir({ 'sources.list': file('deb vanta://archive nocturne main restricted\n', t(30)) }, t(30)),
    }, t(1, 3, 13)),
    home: dir({
      [user]: home({
        Desktop: dir({}, t(2), { owner: user }),
        Documents: dir({
          'notes.txt': mine('Unit 3 — operating systems\n\n- processes, threads, scheduling\n- deadlock: mutual exclusion, hold and wait, no preemption, circular wait\n- read chapter 6 before thursday\n\nBOO 26 — we did it. The certificates are in this folder somewhere.\n\nI didn\'t write the line below this.\n\nYou kept the lights on. Someone noticed.\n', t(1, 3, 13)),
          'BOO-26-certificate.pdf': mine('', t(40), { size: 11494, binary: true, src: 'boo26-certificate.pdf' }),
          'timetable.csv': mine('day,09:00,10:00,11:15,13:30\nMon,OS,DBMS,Maths,Lab\nTue,Networks,OS,Free,Lab\nWed,DBMS,Maths,OS,Library\nThu,OS,Networks,Maths,Lab\nFri,Free,Free,Free,Free\n', t(20)),
          Projects: dir({
            'todo.md': mine('# todo\n\n- [x] finish BOO 26\n- [ ] sleep\n- [ ] find out who sent the envelope\n', t(1)),
          }, t(1), { owner: user }),
        }, t(1, 3, 13), { owner: user }),
        Downloads: dir({
          'VANTA-Setup.pkg': mine('', t(1, 3, 13), { size: 94371840, binary: true }),
          'invitation.txt': mine('You are expected.\n\nBring nothing. Tell no one which door you used.\nThe code on your card is yours alone; it will not work twice.\n\nVANTA will show you the way in.\n', t(1, 3, 14)),
        }, t(1, 3, 14), { owner: user }),
        Music: dir({}, t(30), { owner: user }),
        Pictures: dir({
          Screenshots: dir({}, t(12), { owner: user }),
          'vanta-wallpaper.svg': mine(WALLPAPER, t(1, 3, 13)),
          'card-scan.svg': mine(CARD, t(1, 3, 15)),
        }, t(1, 3, 15), { owner: user }),
        Public: dir({}, t(30), { owner: user }),
        Templates: dir({ 'Empty Document': mine('', t(30)) }, t(30), { owner: user }),
        Videos: dir({
          [recording()]: mine('', t(1, 3, 13), { size: 1373376, binary: true, src: 'seal.mp4|seal.webm', poster: 'seal-poster.jpg' }),
        }, t(1, 3, 13), { owner: user }),
        '.bashrc': mine("# ~/.bashrc\ncase $- in *i*) ;; *) return;; esac\nHISTSIZE=1000\nalias ll='ls -alF'\nalias la='ls -A'\nalias l='ls -CF'\nexport PS1='\\u@\\h:\\w\\$ '\n", t(30)),
        '.profile': mine('# ~/.profile\nif [ -n "$BASH_VERSION" ]; then . "$HOME/.bashrc"; fi\nPATH="$HOME/.local/bin:$PATH"\n', t(30)),
        '.bash_history': mine(bash, t(1, 3, 13)),
        '.vanta': dir({
          'config.json': mine(JSON.stringify({ installedBy: 'organization', installedAt: new Date(t(1, 3, 13)).toISOString(), channel: 'nocturne', telemetry: 'watch' }, null, 2) + '\n', t(1, 3, 13)),
          guests: mine('# guest list — do not edit\n# one line per guest. checked guests have arrived.\n\n[x] ' + user + '\n[ ] \n[ ] \n[ ] \n', t(0, 3, 13), { mode: '-r--r--r--' }),
        }, t(0, 3, 13), { owner: user }),
        '.local': dir({ share: dir({ Trash: dir({ files: dir({}, t(5), { owner: user }), info: dir({}, t(5), { owner: user }) }, t(5), { owner: user }) }, t(30), { owner: user }) }, t(30), { owner: user }),
        '.config': dir({ vanta: dir({ 'flags.json': mine('{\n  "experiments": []\n}\n', t(9)) }, t(9), { owner: user }) }, t(30), { owner: user }),
      }),
      'guest-list': dir({}, t(1, 3, 13), { owner: 'guest-list', mode: 'drwx------' }),
    }, t(1, 3, 13)),
    opt: dir({ vanta: dir({ 'README': file('VANTA browser\nInstalled for you by your organization.\n', t(1, 3, 13)), vanta: bin(188743680, t(1, 3, 13)) }, t(1, 3, 13)) }, t(1, 3, 13)),
    proc: dir({
      cpuinfo: file('processor\t: 0\nmodel name\t: VANTA Virtual CPU @ 3.13GHz\ncores\t\t: 8\n', t(0)),
      meminfo: file('MemTotal:       16303428 kB\nMemFree:         6212880 kB\nMemAvailable:   10489212 kB\n', t(0)),
      version: file('Linux version 6.8.0-vanta (builder@vanta) (gcc 13.2.0) #13 SMP PREEMPT_DYNAMIC\n', t(0)),
    }, t(0)),
    root: dir({ '.bash_history': file('') }, t(1, 3, 13), { mode: 'drwx------' }),
    tmp: dir({}, t(0), { mode: 'drwxrwxrwt' }),
    usr: dir({
      bin: dir(Object.fromEntries(['bash', 'cat', 'cd', 'chmod', 'clear', 'cp', 'date', 'df', 'du', 'echo', 'file', 'find', 'free', 'grep', 'head', 'history', 'hostname', 'kill', 'less', 'ls', 'man', 'mkdir', 'mv', 'nano', 'neofetch', 'ps', 'pwd', 'rm', 'rmdir', 'sort', 'stat', 'sudo', 'tail', 'touch', 'tree', 'uname', 'uniq', 'uptime', 'vanta', 'wc', 'whoami', 'xdg-open', 'base64', 'rev', 'sha256sum', 'xxd'].map(n => [n, bin(40000 + n.length * 3313)])), t(30)),
      share: dir({ doc: dir({ vanta: dir({ 'copyright': file('VANTA — provided by μLearn.\n', t(30)) }, t(30)) }, t(30)) }, t(30)),
    }, t(30)),
    var: dir({
      log: dir({
        syslog: file([
          `${stamp(t(1, 3, 12), 58)} vanta systemd[1]: Started Session 13 of user guest-list.`,
          `${stamp(t(1, 3, 13), 1)} vanta installer[1313]: Package VANTA-Setup.pkg verified.`,
          `${stamp(t(1, 3, 13), 2)} vanta installer[1313]: Installing for 1 guest.`,
          `${stamp(t(1, 3, 13), 9)} vanta installer[1313]: Default browser changed.`,
          `${stamp(t(1, 3, 13), 10)} vanta systemd[1]: Session 13 of user guest-list logged out.`,
          `${stamp(t(0, 9, 41), 22)} vanta kernel: [    0.000000] Linux version 6.8.0-vanta`,
        ].join('\n') + '\n', t(0)),
        vanta: dir({ 'watch.log': file('', t(0), { mode: '-rw-------' }), 'install.log': file('installer: started 03:13\ninstaller: copying VANTA to /opt/vanta\ninstaller: importing profile\ninstaller: done. guest is expected.\n', t(1, 3, 13)) }, t(0)),
      }, t(0)),
      www: dir({}, t(200)),
    }, t(0)),
  }, t(200));
}
