const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Exercise the host script without a daemon or a real data directory.
// In these fixtures the first word of a packet represents its payload digest.
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ccf-install-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const files = path.join(root, 'data', 'releases');
  fs.mkdirSync(files, { recursive: true });
  fs.mkdirSync(path.join(root, 'docker'));
  fs.mkdirSync(path.join(root, 'bin'));
  const script = path.join(root, 'docker', 'apply-catalog.sh');
  fs.copyFileSync(path.join(__dirname, '..', 'docker', 'apply-catalog.sh'), script);
  fs.writeFileSync(path.join(root, 'bin', 'docker'), `#!/bin/sh
set -eu
dir=data/releases
if [ "$2" = restart ]; then
  cut -d' ' -f1 "$dir/catalog.json" > live
  echo restart >> restarts
elif [ "$5" = /app/ccf-server ]; then
  digest=$(cut -d' ' -f1 "$dir/\${7#/app/releases/}")
  if [ "\${8-}" = --against-current ]; then
    case "$MODE" in
      replace) echo newer > "$dir/catalog.json.next" ;;
      append) echo more >> "$dir/.installing/upload" ;;
      conflict) exit 1 ;;
    esac
  fi
  [ "$digest" != broken ] && echo "$digest"
elif [ "$5" = wget ]; then
  printf '{"state":"current","active":{"sha256":"%s"}}' "$(cat live)"
else exit 2; fi
`, { mode: 0o755 });
  const file = name => path.join(files, name);
  const read = name => fs.readFileSync(file(name), 'utf8').trim();
  const write = (name, value) => fs.writeFileSync(file(name), value);
  fs.writeFileSync(path.join(root, 'live'), 'current');
  write('catalog.json', 'current original');
  write('catalog.previous.json', 'backup');
  return {
    read, write, file,
    run(packet, mode = '') {
      write('catalog.json.next', packet);
      const result = spawnSync('sh', [script], { cwd: root, encoding: 'utf8',
        env: { PATH: path.join(root, 'bin') + ':' + process.env.PATH, MODE: mode } });
      assert.ifError(result.error);
      assert.equal(fs.existsSync(file('.installing')), false);
      return result;
    },
    restarted: () => fs.existsSync(path.join(root, 'restarts')),
  };
}

test('repeat uploads keep the original release date and repair a bad mount without restarting', t => {
  const { run, write, read, file, restarted } = fixture(t);
  assert.equal(run('current repacked').status, 0);
  assert.equal(read('catalog.json'), 'current original');
  write('catalog.json', 'broken');
  assert.equal(run('current repair').status, 0);
  assert.equal(read('catalog.json'), 'current repair');
  assert.equal(read('catalog.previous.json'), 'backup');
  assert.equal(fs.existsSync(file('catalog.json.next')), false);
  assert.equal(restarted(), false);
});

test('preview failure and concurrent uploads leave the active file and backup alone', t => {
  const { run, read, restarted } = fixture(t);
  for (const [mode, expected] of [['conflict', 'candidate'], ['append', 'candidatemore'], ['replace', 'newer']]) {
    assert.equal(run('candidate', mode).status, 1);
    assert.equal(read('catalog.json.next'), expected);
    assert.equal(read('catalog.json'), 'current original');
    assert.equal(read('catalog.previous.json'), 'backup');
    assert.equal(restarted(), false);
  }
});

test('a new version backs up only a valid copy of the active release', t => {
  const { run, read, write, restarted } = fixture(t);
  const result = run('new');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(read('catalog.previous.json'), 'current original');
  assert.equal(read('catalog.json'), 'new');
  assert.equal(restarted(), true);
  write('catalog.json', 'broken');
  assert.equal(run('next').status, 0);
  assert.equal(read('catalog.previous.json'), 'current original');
  assert.equal(read('catalog.json'), 'next');
});
