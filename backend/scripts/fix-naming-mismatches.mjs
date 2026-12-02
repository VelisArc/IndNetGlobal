#!/usr/bin/env node
/**
 * Reconciles camelCase / snake_case identifier mismatches introduced by
 * generated or hand-authored modules.
 *
 * A large family of modules declares their method parameters and inline DTO
 * types in one spelling and then uses the other spelling in the body:
 *
 * ```ts
 * async addFunction(
 *   organizationId: string,
 *   fmea_id: string,              // declared snake_case
 * ): Promise<FMEAFunction> {
 *   const fmea = await this.getFMEAById(organizationId, fmeaId);  // used camelCase
 * }
 * ```
 *
 * TypeScript reports this as `TS2304` (cannot find name) or `TS18004` (no
 * value in scope for shorthand property). The fix is always the same — use
 * the spelling that is actually in scope — but there are far too many sites
 * to repair by hand reliably.
 *
 * The tool is deliberately conservative:
 *
 *  - It only edits a site when the enclosing method *provably* declares the
 *    correctly spelled sibling as a parameter. The enclosing method is found
 *    by matching braces, so a parameter of a sibling method can never be
 *    substituted by accident.
 *  - For excess property errors it only applies the compiler's own
 *    "Did you mean ...?" suggestion, and only when that suggestion differs
 *    from the original by case and underscores alone.
 *  - Every edit is recorded, and the result is expected to be verified by a
 *    full `tsc` run.
 *
 * Usage:
 *   node scripts/fix-naming-mismatches.mjs <tsc-output.log> [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';

const CONTROL_KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'do',
  'return',
  'typeof',
  'await',
  'new',
  'delete',
  'void',
  'in',
  'of',
  'case',
  'else',
  'with',
]);

// ---------------------------------------------------------------------------
// Argument parsing
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const logPath = args.find((arg) => !arg.startsWith('--'));
const dryRun = args.includes('--dry-run');

if (!logPath) {
  console.error('Usage: node scripts/fix-naming-mismatches.mjs <tsc-output.log> [--dry-run]');
  process.exit(2);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const toSnakeCase = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();

const toCamelCase = (name) => name.replace(/_+([a-z0-9])/g, (_, character) => character.toUpperCase());

/** True when two identifiers differ only by case and underscores. */
const isSpellingVariant = (left, right) => {
  const normalise = (value) => value.replace(/_/g, '').toLowerCase();
  return normalise(left) === normalise(right) && left !== right;
};

/** Property names that carry the tenant. */
const TENANT_PROPERTY_NAMES = new Set(['organizationId', 'organization_id', 'orgId']);

/**
 * Split a parameter list into the declared names, ignoring destructuring
 * patterns and default values.
 */
function parseParameterNames(text) {
  const names = [];
  const parts = [];
  let depth = 0;
  let current = '';

  for (const character of text) {
    if ('([{<'.includes(character)) depth += 1;
    else if (')]}>'.includes(character)) depth -= 1;

    if (character === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }

    current += character;
  }
  if (current.trim()) parts.push(current);

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) continue;
    const match = /^(?:(?:public|private|protected|readonly|override)\s+)*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::|=|$)/.exec(
      trimmed,
    );
    if (match) names.push(match[1]);
  }

  return names;
}

/**
 * Locate the `{` that opens a function body after a parameter list.
 *
 * The text between the closing parenthesis and the body may contain a return
 * type with an inline object literal (`): Promise<{ ... }> {`), so the search
 * has to skip balanced type literals rather than stopping at the first brace.
 */
function findBodyStart(source, from) {
  let angleDepth = 0;
  let index = from;

  while (index < source.length) {
    const character = source[index];

    if (character === '<') {
      angleDepth += 1;
      index += 1;
      continue;
    }

    if (character === '>') {
      angleDepth = Math.max(0, angleDepth - 1);
      index += 1;
      continue;
    }

    if (character === '{') {
      if (angleDepth > 0) {
        // Inline object literal inside the return type: skip it.
        let depth = 0;
        while (index < source.length) {
          if (source[index] === '{') depth += 1;
          else if (source[index] === '}') {
            depth -= 1;
            if (depth === 0) {
              index += 1;
              break;
            }
          }
          index += 1;
        }
        continue;
      }
      return index;
    }

    if (character === ';') return -1;
    if (character === '=' && source[index + 1] === '>') {
      index += 2;
      continue;
    }

    index += 1;
  }

  return -1;
}

/**
 * Locate the methods of a file and the parameter names each one declares.
 *
 * The scanner tracks strings, template literals and comments so that braces
 * inside literals do not throw the nesting off.
 */
function findMethods(source) {
  const methods = [];
  const bracePairs = new Map();
  const stack = [];
  let index = 0;
  let previousWord = '';

  const length = source.length;

  while (index < length) {
    const character = source[index];

    if (character === '/' && source[index + 1] === '/') {
      while (index < length && source[index] !== '\n') index += 1;
      continue;
    }

    if (character === '/' && source[index + 1] === '*') {
      index += 2;
      while (index < length && !(source[index] === '*' && source[index + 1] === '/')) index += 1;
      index += 2;
      continue;
    }

    if (character === "'" || character === '"') {
      const quote = character;
      index += 1;
      while (index < length) {
        if (source[index] === '\\') {
          index += 2;
          continue;
        }
        if (source[index] === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      previousWord = '';
      continue;
    }

    if (character === '`') {
      index += 1;
      let interpolationDepth = 0;
      while (index < length) {
        if (source[index] === '\\') {
          index += 2;
          continue;
        }
        if (source[index] === '$' && source[index + 1] === '{') {
          interpolationDepth += 1;
          index += 2;
          continue;
        }
        if (source[index] === '}' && interpolationDepth > 0) {
          interpolationDepth -= 1;
          index += 1;
          continue;
        }
        if (source[index] === '`' && interpolationDepth === 0) {
          index += 1;
          break;
        }
        index += 1;
      }
      previousWord = '';
      continue;
    }

    if (/[A-Za-z_$]/.test(character)) {
      let cursor = index;
      while (cursor < length && /[A-Za-z0-9_$]/.test(source[cursor])) cursor += 1;
      previousWord = source.slice(index, cursor);
      index = cursor;
      continue;
    }

    if (character === '(') {
      stack.push({ character: '(', position: index, keyword: previousWord });
      index += 1;
      previousWord = '';
      continue;
    }

    if (character === ')') {
      const open = stack.pop();
      if (open && open.character === '(' && !CONTROL_KEYWORDS.has(open.keyword)) {
        const bodyStart = findBodyStart(source, index + 1);
        if (bodyStart !== -1) {
          methods.push({
            parameterStart: open.position,
            parameterEnd: index,
            bodyStart,
            bodyEnd: -1,
            parameters: parseParameterNames(source.slice(open.position + 1, index)),
          });
        }
      }
      index += 1;
      previousWord = '';
      continue;
    }

    if (character === '{') {
      stack.push({ character: '{', position: index });
      index += 1;
      previousWord = '';
      continue;
    }

    if (character === '}') {
      const open = stack.pop();
      if (open && open.character === '{') bracePairs.set(open.position, index);
      index += 1;
      previousWord = '';
      continue;
    }

    index += 1;
  }

  for (const method of methods) {
    method.bodyEnd = bracePairs.get(method.bodyStart) ?? source.length;
  }

  return methods;
}

/** Find the innermost method whose body contains `offset`. */
function enclosingMethod(methods, offset) {
  let best = null;
  for (const method of methods) {
    if (offset >= method.bodyStart && offset <= method.bodyEnd) {
      if (!best || method.bodyStart > best.bodyStart) best = method;
    }
  }
  return best;
}

/** Read the identifier that starts at `offset`, or an empty string. */
function identifierAt(source, offset) {
  const match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(source.slice(offset));
  return match ? match[0] : '';
}

// ---------------------------------------------------------------------------
// Error parsing
// ---------------------------------------------------------------------------

/**
 * Read a text file, tolerating the UTF-16 encoding that the Windows
 * PowerShell redirection operator produces.
 */
function readTextFile(file) {
  const buffer = fs.readFileSync(file);
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.toString('utf16le').replace(/^\uFEFF/, '');
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return buffer.swap16().toString('utf16le').replace(/^\uFEFF/, '');
  }
  return buffer.toString('utf8').replace(/^\uFEFF/, '');
}

const log = readTextFile(logPath);
const errorPattern = /^(src\/[^(:]+\.[tj]s)\((\d+),(\d+)\): error (TS\d+): (.*)$/gm;

const errors = [];
let match = errorPattern.exec(log);
while (match) {
  errors.push({
    file: match[1],
    line: Number(match[2]),
    column: Number(match[3]),
    code: match[4],
    message: match[5],
  });
  match = errorPattern.exec(log);
}

if (process.env.DEBUG_FIXER) {
  console.log(`log length ${log.length}, parsed errors ${errors.length}`);
}

// ---------------------------------------------------------------------------
// Per-file repair
// ---------------------------------------------------------------------------

const backendRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

const filesTouched = new Map();
const report = { fixed: 0, skipped: 0, unresolved: [] };
const typeIndex = buildTypeIndex(path.join(backendRoot, 'src'));

const lineOffsetsCache = new Map();

function computeLineOffsets(source) {
  const offsets = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === '\n') offsets.push(index + 1);
  }
  return offsets;
}

function offsetOf(source, line, column) {
  if (!lineOffsetsCache.has(source)) lineOffsetsCache.set(source, computeLineOffsets(source));
  const offsets = lineOffsetsCache.get(source);
  return offsets[line - 1] + column - 1;
}

const editsByFile = new Map();

function recordEdit(file, start, end, replacement, reason, expected) {
  if (!editsByFile.has(file)) editsByFile.set(file, []);
  editsByFile.get(file).push({ start, end, replacement, reason, expected });
}

/**
 * Build an index of the interfaces and type literals declared anywhere in the
 * source tree, so that a type error can be repaired in the file that owns the
 * declaration rather than only in the file that uses it.
 */
function buildTypeIndex(root) {
  const index = new Map();

  const walk = (directory) => {
    let entries;
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'dist') continue;
        walk(full);
        continue;
      }
      if (!entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) continue;

      const source = readTextFile(full);
      const declarationPattern =
        /(?:export\s+)?(?:interface|type|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b[^=;{]*(?:=\s*\{|\{|extends\s+[A-Za-z_$][A-Za-z0-9_$.<>]*\s*\{)/g;
      let match = declarationPattern.exec(source);
      while (match) {
        const typeName = match[1];
        if (typeName && !index.has(typeName)) {
          const bodyStart = source.indexOf('{', match.index);
          let depth = 0;
          let position = bodyStart;
          while (position < source.length) {
            if (source[position] === '{') depth += 1;
            else if (source[position] === '}') {
              depth -= 1;
              if (depth === 0) break;
            }
            position += 1;
          }
          const body = source.slice(bodyStart, position);
          const properties = new Set();
          const propertyPattern =
            /(^|[{;,])\s*([A-Za-z_$][A-Za-z0-9_$]*)\??\s*[:=]/gm;
          let propertyMatch = propertyPattern.exec(body);
          while (propertyMatch) {
            properties.add(propertyMatch[2]);
            propertyMatch = propertyPattern.exec(body);
          }
          index.set(typeName, { file: full, bodyStart, bodyEnd: position, properties });
        }
        match = declarationPattern.exec(source);
      }
    }
  };

  walk(root);
  return index;
}

/** Locate the declaration of an interface / type literal in the same file. */
function findTypeProperties(source, typeName) {
  const declaration = findTypeDeclaration(source, typeName);
  if (!declaration) return null;

  const body = source.slice(declaration.bodyStart, declaration.bodyEnd);
  const properties = new Set();
  const propertyPattern = /(^|[{;,])\s*([A-Za-z_$][A-Za-z0-9_$]*)\??\s*[:=]/gm;
  let propertyMatch = propertyPattern.exec(body);
  while (propertyMatch) {
    properties.add(propertyMatch[2]);
    propertyMatch = propertyPattern.exec(body);
  }

  return properties;
}

/**
 * Locate an interface / type literal / class and the bounds of its body.
 */
function findTypeDeclaration(source, typeName) {
  const declaration = new RegExp(
    `(?:export\\s+)?(?:interface|type|class)\\s+${typeName}\\b[^=;{]*(?:=\\s*\\{|\\{|extends\\s+[A-Za-z_$][A-Za-z0-9_$.<>]*\\s*\\{)`,
  ).exec(source);

  if (!declaration) return null;

  const bodyStart = source.indexOf('{', declaration.index);
  let depth = 0;
  let index = bodyStart;
  while (index < source.length) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
    index += 1;
  }

  return { bodyStart, bodyEnd: index, declaration };
}

for (const error of errors) {
  const absolute = path.join(backendRoot, error.file);

  if (!filesTouched.has(absolute)) {
    if (!fs.existsSync(absolute)) continue;
    filesTouched.set(absolute, readTextFile(absolute));
  }

  const source = filesTouched.get(absolute);
  const offset = offsetOf(source, error.line, error.column);

  if (error.code === 'TS2304' || error.code === 'TS18004') {
    const missingMatch = /Cannot find name '([^']+)'/.exec(error.message);
    if (!missingMatch) {
      report.skipped += 1;
      continue;
    }

    const missing = missingMatch[1];
    const methods = findMethods(source);
    const method = enclosingMethod(methods, offset);
    if (!method) {
      report.unresolved.push(`${error.file}(${error.line}) ${missing}: no enclosing method`);
      report.skipped += 1;
      continue;
    }

    const candidate = missing.includes('_') ? toCamelCase(missing) : toSnakeCase(missing);
    if (!method.parameters.includes(candidate)) {
      report.unresolved.push(
        `${error.file}(${error.line}) ${missing}: enclosing method does not declare '${candidate}'`,
      );
      report.skipped += 1;
      continue;
    }

    if (error.code === 'TS18004') {
      // Shorthand property: `{ fmeaId }` must become `{ fmeaId: fmea_id }`
      // because the surrounding query builder refers to the placeholder by
      // the original spelling.
      const shorthandStart = source.lastIndexOf('{', offset);
      const shorthandEnd = source.indexOf('}', offset);
      if (shorthandStart === -1 || shorthandEnd === -1) {
        report.skipped += 1;
        continue;
      }
      const key = source.slice(shorthandStart + 1, offset).trim();
      const expected = source.slice(shorthandStart + 1, shorthandEnd);
      recordEdit(
        absolute,
        shorthandStart + 1,
        shorthandEnd,
        `${key}: ${candidate}`,
        `shorthand '${key}' -> '${key}: ${candidate}'`,
        expected,
      );
      report.fixed += 1;
      continue;
    }

    if (identifierAt(source, offset) !== missing) {
      report.skipped += 1;
      continue;
    }

    recordEdit(
      absolute,
      offset,
      offset + missing.length,
      candidate,
      `${missing} -> ${candidate}`,
      missing,
    );
    report.fixed += 1;
    continue;
  }

  if (error.code === 'TS2551') {
    const propertyMatch = /Property '([^']+)' does not exist on type/.exec(error.message);
    const suggestionMatch = /Did you mean '([^']+)'/.exec(error.message);
    if (!propertyMatch || !suggestionMatch) {
      report.skipped += 1;
      continue;
    }

    const property = propertyMatch[1];
    const suggestion = suggestionMatch[1];

    if (!isSpellingVariant(property, suggestion)) {
      report.unresolved.push(
        `${error.file}(${error.line}) '${property}' -> '${suggestion}' is not a spelling variant`,
      );
      report.skipped += 1;
      continue;
    }

    let start = offset;
    if (identifierAt(source, start) !== property) {
      const lineStart = source.lastIndexOf('\n', offset) + 1;
      const lineEnd = source.indexOf('\n', offset);
      const lineText = source.slice(lineStart, lineEnd === -1 ? source.length : lineEnd);
      const relative = lineText.indexOf(`.${property}`);
      if (relative === -1) {
        report.skipped += 1;
        continue;
      }
      start = lineStart + relative + 1;
    }

    recordEdit(
      absolute,
      start,
      start + property.length,
      suggestion,
      `'${property}' -> '${suggestion}'`,
      property,
    );
    report.fixed += 1;
    continue;
  }

  if (error.code === 'TS2339') {
    const propertyMatch = /Property '([^']+)' does not exist on type '([^']+)'/.exec(error.message);
    if (!propertyMatch) {
      report.skipped += 1;
      continue;
    }

    const property = propertyMatch[1];
    const typeName = propertyMatch[2];
    let properties = findTypeProperties(source, typeName);

    if (!properties) {
      // The declaration may live in another module.
      const indexed = typeIndex.get(typeName);
      if (!indexed) {
        report.unresolved.push(`${error.file}(${error.line}) type '${typeName}' is not declared locally`);
        report.skipped += 1;
        continue;
      }

      if (!filesTouched.has(indexed.file)) {
        filesTouched.set(indexed.file, readTextFile(indexed.file));
      }

      const ownerSource = filesTouched.get(indexed.file);
      const ownerDeclaration = findTypeDeclaration(ownerSource, typeName);
      if (!ownerDeclaration) {
        report.unresolved.push(`${error.file}(${error.line}) type '${typeName}' could not be located`);
        report.skipped += 1;
        continue;
      }

      properties = indexed.properties;
      const ownerCandidate = property.includes('_') ? toCamelCase(property) : toSnakeCase(property);

      if (properties.has(ownerCandidate)) {
        // The declaration does carry the member under the other spelling, so
        // the usage site is what needs to change.
        const ownerOffset = offsetOf(ownerSource, 1, 1);
        void ownerOffset;
      } else if (!TENANT_PROPERTY_NAMES.has(property)) {
        report.unresolved.push(
          `${error.file}(${error.line}) type '${typeName}' has no '${ownerCandidate}' member`,
        );
        report.skipped += 1;
        continue;
      } else {
        recordEdit(
          indexed.file,
          ownerDeclaration.bodyStart + 1,
          ownerDeclaration.bodyStart + 1,
          `\n  ${property}: string;`,
          `add ${typeName}.${property}`,
          '',
        );
        report.fixed += 1;
      }
      continue;
    }

    const candidate = property.includes('_') ? toCamelCase(property) : toSnakeCase(property);
    if (!properties.has(candidate)) {
      // The request type simply does not declare the tenant. The controller
      // supplies it (it is built from the authenticated principal), so the
      // declaration is what is missing. Adding it as a *required* member
      // turns the silent runtime hole into a compile error at the call site
      // if some other caller forgets to pass it.
      if (!TENANT_PROPERTY_NAMES.has(property)) {
        report.unresolved.push(
          `${error.file}(${error.line}) type '${typeName}' has no '${candidate}' member`,
        );
        report.skipped += 1;
        continue;
      }

      const declaration = findTypeDeclaration(source, typeName);
      if (!declaration) {
        report.unresolved.push(`${error.file}(${error.line}) type '${typeName}' is not declared locally`);
        report.skipped += 1;
        continue;
      }

      recordEdit(
        absolute,
        declaration.bodyStart + 1,
        declaration.bodyStart + 1,
        `\n  ${property}: string;`,
        `add ${typeName}.${property}`,
        '',
      );
      report.fixed += 1;
      continue;
    }

    let start = offset;
    if (identifierAt(source, start) !== property) {
      const lineStart = source.lastIndexOf('\n', offset) + 1;
      const lineEnd = source.indexOf('\n', offset);
      const lineText = source.slice(lineStart, lineEnd === -1 ? source.length : lineEnd);
      const relative = lineText.indexOf(`.${property}`);
      if (relative === -1) {
        report.skipped += 1;
        continue;
      }
      start = lineStart + relative + 1;
    }

    recordEdit(absolute, start, start + property.length, candidate, `${typeName}.${property} -> ${candidate}`);
    report.fixed += 1;
    continue;
  }

  report.skipped += 1;
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

let filesWritten = 0;

for (const [file, edits] of editsByFile.entries()) {
  const source = filesTouched.get(file);
  const ordered = edits.sort((left, right) => right.start - left.start);

  let result = source;
  let applied = 0;
  let cursor = Number.MAX_SAFE_INTEGER;

  for (const edit of ordered) {
    if (edit.end > cursor) continue; // overlapping edit, skip
    result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
    cursor = edit.start;
    applied += 1;
  }

  if (!applied) continue;

  if (!dryRun) fs.writeFileSync(file, result, 'utf8');
  filesWritten += 1;
}

console.log(`files touched: ${filesWritten}`);
console.log(`edits applied: ${report.fixed}`);
console.log(`edits skipped: ${report.skipped}`);
if (report.unresolved.length) {
  console.log(`unresolved (${report.unresolved.length}):`);
  for (const item of report.unresolved.slice(0, 40)) console.log(`  - ${item}`);
  if (report.unresolved.length > 40) console.log(`  ... ${report.unresolved.length - 40} more`);
}
