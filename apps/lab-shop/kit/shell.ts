/**
 * In-memory shell used by command-injection style labs. Nothing is ever executed on the host:
 * the interpreter understands a small, realistic subset (quoting, ; && || | $() backticks,
 * redirection, variables and globs) over a virtual filesystem.
 */
export interface ShellWorld {
  files: Record<string, string>;
  env?: Record<string, string>;
  cwd?: string;
  /** Extra commands, e.g. the program the lab wraps. */
  commands?: Record<string, (args: string[], io: ShellIO) => { out: string; code: number }>;
}
export interface ShellIO {
  stdin: string;
  files: Record<string, string>;
  env: Record<string, string>;
  cwd: string;
  resolve: (path: string) => string;
  run: (argv: string[], stdin?: string) => { out: string; code: number };
}

const LIMIT = 16_000;

export function runShell(line: string, world: ShellWorld): { out: string; code: number } {
  const files = world.files;
  const env: Record<string, string> = {
    HOME: '/home/app',
    PWD: world.cwd ?? '/srv/app',
    PATH: '/usr/bin',
    ...(world.env ?? {}),
  };
  let budget = 60;
  const cwd = () => env.PWD!;

  const resolve = (p: string) => {
    const parts: string[] = [];
    for (const seg of (p.startsWith('/') ? p : cwd() + '/' + p).split('/')) {
      if (seg === '' || seg === '.') continue;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    }
    return '/' + parts.join('/');
  };
  const isDir = (p: string) =>
    Object.keys(files).some((f) => f.startsWith(p === '/' ? '/' : p + '/'));
  const glob = (word: string): string[] => {
    if (!/[*?]/.test(word)) return [word];
    const pattern = resolve(word);
    const re = new RegExp(
      '^' +
        pattern
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '[^/]*')
          .replace(/\?/g, '[^/]') +
        '$',
    );
    const hits = Object.keys(files)
      .filter((f) => re.test(f))
      .sort();
    return hits.length ? hits : [word];
  };
  const list = (dir: string) => {
    const prefix = dir === '/' ? '/' : dir + '/';
    return [
      ...new Set(
        Object.keys(files)
          .filter((f) => f.startsWith(prefix))
          .map((f) => f.slice(prefix.length).split('/')[0]!),
      ),
    ].sort();
  };

  const builtin = (argv: string[], stdin: string): { out: string; code: number } => {
    const [name = '', ...args] = argv;
    const ok = (out: string) => ({ out, code: 0 });
    const fail = (out: string, code = 1) => ({ out, code });
    const plain = args.filter((a) => !a.startsWith('-'));
    const read = (p: string) => (Object.hasOwn(files, resolve(p)) ? files[resolve(p)]! : null);
    const input = () => {
      if (!plain.length) return ok(stdin);
      const out: string[] = [];
      for (const p of plain) {
        const content = read(p);
        if (content === null) return fail(`${name}: ${p}: No such file or directory\n`);
        out.push(content.endsWith('\n') ? content : content + '\n');
      }
      return ok(out.join(''));
    };
    const custom = world.commands?.[name];
    if (custom)
      return custom(args, {
        stdin,
        files,
        env,
        cwd: cwd(),
        resolve,
        run: (a, s) => builtin(a, s ?? ''),
      });
    switch (name) {
      case 'echo':
        return ok(
          args.filter((a, i) => !(i === 0 && a === '-n')).join(' ') +
            (args[0] === '-n' ? '' : '\n'),
        );
      case 'printf':
        return ok(args.join(' '));
      case 'cat':
        return input();
      case 'head':
      case 'tail': {
        const n = Number(/^-n?(\d+)$/.exec(args.find((a) => /^-n?\d+$/.test(a)) ?? '')?.[1] ?? 10);
        const got = input();
        if (got.code) return got;
        const lines = got.out.replace(/\n$/, '').split('\n');
        return ok((name === 'head' ? lines.slice(0, n) : lines.slice(-n)).join('\n') + '\n');
      }
      case 'base64': {
        const got = input();
        return got.code
          ? got
          : ok(
              Buffer.from(
                args.includes('-d')
                  ? Buffer.from(got.out.trim(), 'base64').toString('utf8')
                  : got.out,
              ).toString(args.includes('-d') ? 'utf8' : 'base64') + '\n',
            );
      }
      case 'rev': {
        const got = input();
        return got.code
          ? got
          : ok(
              got.out
                .split('\n')
                .map((l) => [...l].reverse().join(''))
                .join('\n'),
            );
      }
      case 'grep': {
        const [pattern = '', ...rest] = plain;
        const source = rest.length ? rest.map((p) => read(p) ?? '').join('\n') : stdin;
        const hits = source.split('\n').filter((l) => l.includes(pattern) && l !== '');
        return hits.length ? ok(hits.join('\n') + '\n') : fail('');
      }
      case 'ls': {
        const dir = resolve(plain[0] ?? '.');
        if (Object.hasOwn(files, dir)) return ok(dir + '\n');
        if (!isDir(dir))
          return fail(`ls: cannot access '${plain[0]}': No such file or directory\n`, 2);
        return ok(list(dir).join('\n') + '\n');
      }
      case 'find': {
        const root = resolve(plain[0] ?? '.');
        const named = args.indexOf('-name');
        const re =
          named >= 0
            ? new RegExp(
                '^' + (args[named + 1] ?? '').replace(/[.+]/g, '\\$&').replace(/\*/g, '.*') + '$',
              )
            : null;
        return ok(
          Object.keys(files)
            .filter((f) => f.startsWith(root) && (!re || re.test(f.split('/').pop()!)))
            .join('\n') + '\n',
        );
      }
      case 'pwd':
        return ok(cwd() + '\n');
      case 'cd': {
        const dir = resolve(plain[0] ?? env.HOME!);
        if (!isDir(dir)) return fail(`cd: ${plain[0]}: No such directory\n`);
        env.PWD = dir;
        return ok('');
      }
      case 'id':
        return ok('uid=1001(app) gid=1001(app)\n');
      case 'whoami':
        return ok('app\n');
      case 'env':
      case 'printenv':
        return ok(
          Object.entries(env)
            .map(([k, v]) => `${k}=${v}`)
            .join('\n') + '\n',
        );
      case 'sleep':
        env.__slept = String(Math.min(10, Number(env.__slept ?? 0) + (Number(args[0]) || 0)));
        return ok('');
      case 'true':
        return ok('');
      case 'false':
        return fail('');
      case 'test':
      case '[': {
        const a = args.filter((x) => x !== ']');
        let result = false;
        if (a[0] === '-f') result = read(a[1] ?? '') !== null;
        else if (a[0] === '-d') result = isDir(resolve(a[1] ?? ''));
        else if (a[1] === '=') result = a[0] === a[2];
        else if (a[1] === '!=') result = a[0] !== a[2];
        return result ? ok('') : fail('');
      }
      case 'cut': {
        const spec = args.join(' ');
        const chars = /-c ?(\d+)(?:-(\d+))?/.exec(spec);
        const got = input.call(null);
        const source = got.code ? stdin : plain.length && !/^\d/.test(plain[0]!) ? got.out : stdin;
        if (!chars) return fail('cut: only -c is supported\n');
        const from = Number(chars[1]);
        const to = Number(chars[2] ?? chars[1]);
        return ok(
          source
            .split('\n')
            .map((l) => l.slice(from - 1, to))
            .join('\n'),
        );
      }
      default:
        return fail(`sh: ${name}: command not found\n`, 127);
    }
  };

  /** Parse and execute `src`, honouring quotes and command substitution. */
  const exec = (src: string, depth: number): { out: string; code: number } => {
    let i = 0;
    let words: string[] = [];
    let word: string | null = null;
    let quotedWord = false;
    let pipeline: { words: string[]; redirect: { path: string; append: boolean } | null }[] = [];
    let redirect: { path: string; append: boolean } | null = null;
    let pendingRedirect: boolean | null = null;
    let output = '';
    let status = 0;
    let skip = false;

    const push = (text: string) => {
      word = (word ?? '') + text;
    };
    const endWord = () => {
      if (word === null) return;
      const expanded = quotedWord ? [word] : glob(word);
      if (pendingRedirect !== null) {
        redirect = { path: resolve(expanded[0]!), append: pendingRedirect };
        pendingRedirect = null;
      } else words.push(...expanded);
      word = null;
      quotedWord = false;
    };
    const endCommand = () => {
      endWord();
      if (words.length || redirect) pipeline.push({ words, redirect });
      words = [];
      redirect = null;
    };
    const endPipeline = (operator: string) => {
      endCommand();
      if (!skip && pipeline.length) {
        let stdin = '';
        for (let k = 0; k < pipeline.length; k++) {
          const cmd = pipeline[k]!;
          if (--budget < 0) return false;
          const res = cmd.words.length ? builtin(cmd.words, stdin) : { out: '', code: 0 };
          status = res.code;
          let out = res.out.slice(0, LIMIT);
          if (cmd.redirect) {
            if (cmd.redirect.path !== '/dev/null' && Object.keys(files).length < 200)
              files[cmd.redirect.path] =
                ((cmd.redirect.append ? files[cmd.redirect.path] : '') ?? '') + out;
            out = '';
          }
          if (k === pipeline.length - 1) output = (output + out).slice(0, LIMIT);
          else stdin = out;
        }
      }
      pipeline = [];
      skip = operator === '&&' ? status !== 0 : operator === '||' ? status === 0 : false;
      return true;
    };
    /** Unquoted expansions are split into words, like a real shell. */
    const variable = (split: boolean) => {
      const m = /^\$(\{(\w+)\}|(\w+))/.exec(src.slice(i));
      if (!m) return false;
      const name = m[2] ?? m[3]!;
      const value = env[name] ?? (name === 'IFS' ? ' ' : '');
      i += m[0].length;
      if (!split) push(value);
      else
        value.split(/\s+/).forEach((piece, n) => {
          if (n > 0) endWord();
          if (piece) push(piece);
        });
      return true;
    };
    const substitution = (split: boolean) => {
      let inner: string;
      if (src[i] === '`') {
        const end = src.indexOf('`', i + 1);
        inner = src.slice(i + 1, end < 0 ? src.length : end);
        i = end < 0 ? src.length : end + 1;
      } else {
        let level = 1;
        let j = i + 2;
        for (; j < src.length && level; j++) level += src[j] === '(' ? 1 : src[j] === ')' ? -1 : 0;
        inner = src.slice(i + 2, j - 1);
        i = j;
      }
      const result = depth < 3 ? exec(inner, depth + 1).out.replace(/\n+$/, '') : '';
      if (!split) return push(result);
      const pieces = result.split(/\s+/);
      pieces.forEach((piece, n) => {
        if (n > 0) endWord();
        if (piece) push(piece);
      });
    };

    while (i < src.length) {
      const ch = src[i]!;
      if (ch === "'") {
        const end = src.indexOf("'", i + 1);
        if (end < 0) return { out: 'sh: unterminated quoted string\n', code: 2 };
        push(src.slice(i + 1, end));
        quotedWord = true;
        i = end + 1;
      } else if (ch === '"') {
        i++;
        push('');
        quotedWord = true;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\' && '"\\$`'.includes(src[i + 1] ?? '')) {
            push(src[i + 1]!);
            i += 2;
          } else if (src[i] === '`' || src.startsWith('$(', i)) substitution(false);
          else if (src[i] === '$' && variable(false)) continue;
          else push(src[i++]!);
        }
        if (src[i] !== '"') return { out: 'sh: unterminated quoted string\n', code: 2 };
        i++;
      } else if (ch === '\\') {
        if (src[i + 1] !== undefined && src[i + 1] !== '\n') push(src[i + 1]!);
        i += 2;
      } else if (ch === '`' || src.startsWith('$(', i)) substitution(true);
      else if (ch === '$' && variable(true)) continue;
      else if (ch === ' ' || ch === '\t') {
        endWord();
        i++;
      } else if (ch === ';' || ch === '\n') {
        if (!endPipeline(';')) break;
        i++;
      } else if (src.startsWith('&&', i) || src.startsWith('||', i)) {
        if (!endPipeline(src.slice(i, i + 2))) break;
        i += 2;
      } else if (ch === '&') {
        if (!endPipeline(';')) break;
        i++;
      } else if (ch === '|') {
        endCommand();
        i++;
      } else if (ch === '>') {
        if (word !== null && /^\d$/.test(word)) word = null;
        endWord();
        pendingRedirect = src[i + 1] === '>';
        i += pendingRedirect ? 2 : 1;
      } else if (ch === '<') {
        endWord();
        i++;
      } else if (ch === '#' && word === null) break;
      else {
        push(ch);
        i++;
      }
    }
    endPipeline(';');
    return { out: output, code: status };
  };

  return exec(line.slice(0, 2000), 0);
}
