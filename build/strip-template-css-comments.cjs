
// ===========================================================================
// strip-template-css-comments.cjs
// ===========================================================================
//
// Minifies one source file, first removing the CSS comments written inside
// its template literals. Documented in build.MD.

const fs = require('fs');
const { minify } = require('terser');

const OWN_LINE_COMMENT = /^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\r?\n/gm;

const INLINE_COMMENT = /\/\*[\s\S]*?\*\//g;

function looksLikeStylesheet(text) {
  return text.includes('{') && text.includes('}') && text.includes(';');
}

function hasSplitComment(text) {
  const opens = (text.match(/\/\*/g) || []).length;
  const closes = (text.match(/\*\//g) || []).length;
  return opens !== closes;
}

function strip(text) {
  return text.replace(OWN_LINE_COMMENT, '').replace(INLINE_COMMENT, '');
}

function walk(node, visit, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  visit(node);
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (Array.isArray(value)) value.forEach(child => walk(child, visit, seen));
    else if (value && typeof value === 'object') walk(value, visit, seen);
  }
}

async function main() {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) {
    console.error('Usage: strip-template-css-comments.cjs <src> <out>');
    process.exit(1);
  }

  const code = fs.readFileSync(src, 'utf8');

  const parsed = await minify(code, {
    compress: false,
    mangle: false,
    format: { ast: true, code: false }
  });

  const refused = [];
  let removed = 0;

  walk(parsed.ast, (node) => {
    if (node.TYPE !== 'TemplateString') return;

    const segments = (node.segments || []).filter(s => s && s.TYPE === 'TemplateSegment');
    if (!segments.length) return;

    if (!looksLikeStylesheet(segments.map(s => s.value).join(' '))) return;

    for (const segment of segments) {
      if (!segment.raw.includes('/*') && !segment.raw.includes('*/')) continue;

      if (hasSplitComment(segment.raw)) {
        refused.push(segment.raw.trim().slice(0, 80));
        continue;
      }

      const before = segment.raw;
      segment.raw = strip(segment.raw);
      segment.value = strip(segment.value);
      if (segment.raw !== before) removed++;
    }
  });

  if (refused.length) {
    console.error(`\nError: ${src} has a CSS comment split across an `
      + 'interpolation, which cannot be cut without stranding half of it. '
      + 'Move the ${...} out of the comment.\n  '
      + refused.join('\n  '));
    process.exit(1);
  }

  const result = await minify(parsed.ast, {
    compress: true,
    mangle: true,
    format: { comments: false }
  });

  if (result.error) throw result.error;
  fs.writeFileSync(out, result.code);

  if (removed) process.stdout.write(` (${removed} css comment segments stripped)`);
}

main().catch(err => {
  console.error(`Error minifying ${process.argv[2]}: ${err.message}`);
  process.exit(1);
});
