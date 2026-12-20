#!/usr/bin/env node
// Swallowed code: a statement written after a `//` comment on the same line is part of the comment and never runs.
// The files here are dense (several statements a line, a comment at the end of one), so a statement added at the end
// of a line that already ends in a comment disappears without a sound, as in
//   a(); // the note b();
// This finds a comment that follows code on its line and itself reads as code: a call ended by a semicolon, a
// declaration, an assignment ended by a semicolon, an if/for/while with a brace, a return with a semicolon.
// Code meant to be read in a comment goes in backticks (`a(); b();`), which this leaves alone; a line it is wrong
// about ends with `comments: ok`.
//   node tools/check-comments.mjs [dir or file ...]     (default: src/). Exit 1 and a line a hit when any is found.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// the line comments of a source, each with its line (1-based), the code before it on that line and its text.
// A small scanner: strings, templates (with ${} inside), block comments and regular expressions are skipped
export function lineComments(src) {
  const out = []; let i = 0, line = 1, lineStart = 0, prev = ''; const n = src.length, braces = [];
  const regexOk = () => !prev || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || /\b(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/.test(prev);
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { line++; lineStart = i + 1; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '/' && d === '/') { const end = src.indexOf('\n', i); const e = end < 0 ? n : end; out.push({ line, before: src.slice(lineStart, i), text: src.slice(i + 2, e) }); i = e; continue; }
    if (c === '/' && d === '*') { const end = src.indexOf('*/', i + 2), e = end < 0 ? n : end + 2; for (let k = i; k < e; k++) if (src[k] === '\n') { line++; lineStart = k + 1; } i = e; continue; }
    if (c === '\'' || c === '"') { i++; while (i < n && src[i] !== c && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1; i++; prev = 'x'; continue; }
    if (c === '`' || (c === '}' && braces.length && braces[braces.length - 1] === 't')) {
      if (c === '}') braces.pop(); i++;
      while (i < n && src[i] !== '`') { if (src[i] === '\\') { i += 2; continue; } if (src[i] === '$' && src[i + 1] === '{') { braces.push('t'); i += 2; break; } if (src[i] === '\n') { line++; lineStart = i + 1; } i++; }
      if (src[i] === '`') { i++; prev = 'x'; } else prev = '{';
      continue;
    }
    if (c === '/' && regexOk()) { i++; let cls = false; while (i < n && src[i] !== '\n') { const r = src[i]; if (r === '\\') { i += 2; continue; } if (r === '[') cls = true; else if (r === ']') cls = false; else if (r === '/' && !cls) break; i++; } i++; while (/[a-z]/.test(src[i] || '')) i++; prev = 'x'; continue; }
    if (c === '{') braces.push('b'); else if (c === '}') braces.pop();
    if (/[\w$]/.test(c)) { let j = i; while (j < n && /[\w$]/.test(src[j])) j++; prev = src.slice(i, j); i = j; continue; }
    prev = c; i++;
  }
  return out;
}
// does a comment's text read as code?
const CODE = [
  /[A-Za-z_$][\w$.]*\((?:[^()]|\([^()]*\))*\)\s*;/,       // a call, then a semicolon: `b();`
  /(?:^|[\s;{])(?:const|let|var)\s+[\w$[\]{},\s]+=[^=>]/,    // a declaration: `const x =`
  /[\w$\])]\s*(?:[+\-*/]?=)\s*[^=\s>][^;]*;/,               // an assignment, then a semicolon: `x = 1;`
  /\b(?:if|for|while)\s*\([^)]*\)\s*\{/,                    // a block: `if (x) {`
  /\breturn\b[^;]*;/,                                        // `return x;`
  /\b[A-Za-z_$][\w$]*:\s*[\w$.]+\((?:[^()]|\([^()]*\))*\)\s*,/, // an object's entry whose value is a call, then a comma: `key: f(x),`
];
export function swallowed(c) {
  if (!c.before.trim() || /comments: ok\s*$/.test(c.text)) return false; // a comment on a line of its own is prose; a deliberate case says so
  const t = c.text.replace(/`[^`]*`/g, ''); return CODE.some(r => r.test(t));
}
export function checkSource(src) { return lineComments(src).filter(swallowed); }
function files(p) { const st = statSync(p); if (st.isFile()) return /\.(m?js|cjs)$/.test(p) ? [p] : []; return readdirSync(p).sort().flatMap(f => files(join(p, f))); }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const roots = process.argv.slice(2); if (!roots.length) roots.push('src');
  let hits = 0;
  for (const f of roots.flatMap(files)) for (const c of checkSource(readFileSync(f, 'utf8'))) { hits++; console.log(`${relative('.', f)}:${c.line}: code after a comment does not run: //${c.text.slice(0, 120)}`); }
  if (hits) { console.log(`${hits} line${hits > 1 ? 's' : ''} with code swallowed by a comment. Move the code before the comment, put code meant as text in backticks, or end the line with "comments: ok".`); process.exit(1); }
  console.log('No code swallowed by a comment.');
}
