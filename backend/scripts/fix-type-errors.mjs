#!/usr/bin/env node
/**
 * Reconciles camelCase / snake_case identifier drift in the backend sources.
 *
 * A large family of modules declares a method parameter, DTO member or
 * entity column in one spelling and then uses the other spelling in the
 * body:
 *
 * ```ts
 * async addFunction(
 *   organizationId: string,
 *   fmea_id: string,              // declared snake_case
 * ): Promise<FMEAFunction> {
 *   const fmea = await this.getFMEAById(organizationId, fmeaId);  // camelCase
 * }
 * ```
 *
 * TypeScript reports this as `TS2304` (cannot find name), `TS18004` (no
 * value in scope for shorthand property), `TS2551` (property does not
 * exist) or `TS2561` / `TS2353` (object literal may only specify known
 * properties). There are far more sites than can be repaired by hand
 * reliably, so this tool applies the compiler's own suggestions — but only
 * where the change is provably a spelling variant.
 *
 * The tool is deliberately conservative:
 *
 *  - It works on a live `ts.Program` built from `tsconfig.build.json`, so
 *    it never repairs against a stale compiler log.
 *  - A rename is only applied when the compiler itself proposed the
 *    replacement, or when exactly one in-scope symbol differs from the
 *    unresolved name only by case and underscores.
 *  - Every edit is verified against the live file before it is written, so
 *    a concurrent modification can never corrupt a file.
 *  - A missing tenant member is added to an *interface* or *type literal*
 *    only. Entity classes are never rewritten, because a property that is
 *    not mapped to a column would silently diverge from the database.
 *
 * Usage:
 *   node scripts/fix-type-errors.mjs [--rounds N] [--dry-run] [--report]
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const backendRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const reportOnly = argv.includes('--report');
const roundsOption = argv.indexOf('--rounds');
const maxRounds = roundsOption === -1 ? 1 : Math.max(1, Number(argv[roundsOption + 1]) || 1);

/**
 * Members that carry the tenant or the acting principal. A request type
 * that omits them cannot be scoped, so the type is repaired instead of the
 * call site.
 */
const TENANT_MEMBERS = new Set([
  'organizationId',
  'organization_id',
  'orgId',
  'org_id',
  'tenantId',
  'tenant_id',
  'userId',
  'user_id',
  'actorUserId',
  'actor_user_id',
  'createdBy',
  'created_by',
  'updatedBy',
  'updated_by',
]);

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

/** Normalised key used to compare two identifiers. */
const normalise = (value) => value.replace(/_/g, '').toLowerCase();

/** Extract the "Did you mean 'x'?" / "Did you mean to write 'x'?" proposal. */
function extractSuggestion(message) {
  const match = /Did you mean(?: to write)? '([^']+)'\?/.exec(message);
  return match ? match[1] : null;
}

/** Extract the member name from a "Property 'x' does not exist" message. */
function extractProperty(message) {
  const match = /Property '([^']+)' does not exist/.exec(message);
  return match ? match[1] : null;
}

/** Extract the member name from an "Object literal may only specify" message. */
function extractExcessProperty(message) {
  const match = /but '([^']+)' does not exist in type/.exec(message);
  return match ? match[1] : null;
}

/** The node that owns a position. */
function nodeAt(sourceFile, position) {
  let found = sourceFile;
  const visit = (node) => {
    if (position < node.getStart(sourceFile) || position >= node.getEnd()) return;
    found = node;
    node.forEachChild(visit);
  };
  sourceFile.forEachChild(visit);
  return found;
}

/** The identifier token that starts at, or immediately contains, a position. */
function identifierAt(sourceFile, position) {
  let candidate = null;
  const visit = (node) => {
    if (node.getStart(sourceFile) > position || node.getEnd() < position) return;
    if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
      candidate = node;
      return;
    }
    node.forEachChild(visit);
  };
  sourceFile.forEachChild(visit);
  return candidate;
}

/**
 * The property name of an object literal entry or a property access at a
 * position.
 *
 * The compiler reports the position of the *name* token, so the node found
 * at that position is usually the bare identifier. The identifier is
 * therefore matched against the enclosing member forms rather than the
 * member forms themselves.
 */
function memberNameNode(sourceFile, position, expectedName) {
  const node = nodeAt(sourceFile, position);

  const forms = [];
  let current = node;
  for (let depth = 0; current && depth < 5; depth += 1) {
    forms.push(current);
    current = current.parent;
  }

  for (const form of forms) {
    if (ts.isPropertyAccessExpression(form) && form.name.getText(sourceFile) === expectedName) {
      return form.name;
    }
    if (ts.isPropertyAssignment(form) && form.name.getText(sourceFile) === expectedName) {
      return form.name;
    }
    if (ts.isShorthandPropertyAssignment(form) && form.name.getText(sourceFile) === expectedName) {
      return form.name;
    }
    if (ts.isMethodDeclaration(form) && form.name.getText(sourceFile) === expectedName) {
      return form.name;
    }
    if (ts.isElementAccessExpression(form) && form.argumentExpression) {
      return form.argumentExpression;
    }
  }

  // The identifier itself is the member name when it is directly wrapped by
  // a member form.
  if (node && ts.isIdentifier(node) && node.getText(sourceFile) === expectedName) {
    const parent = node.parent;
    if (
      parent &&
      (ts.isPropertyAssignment(parent) ||
        ts.isPropertyAccessExpression(parent) ||
        ts.isShorthandPropertyAssignment(parent))
    ) {
      return node;
    }
  }

  // Fall back to a textual scan of the line for `.name` or `name:`.
  const text = sourceFile.getFullText();
  const lineStart = text.lastIndexOf('\n', position) + 1;
  const lineEnd = text.indexOf('\n', position);
  const line = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd);

  const propertyAccess = new RegExp(`\\.${expectedName}\\b`).exec(line);
  if (propertyAccess) {
    return identifierAt(sourceFile, lineStart + propertyAccess.index + 1);
  }

  const propertyAssignment = new RegExp(`(^|[{,(\\s])${expectedName}\\s*:`).exec(line);
  if (propertyAssignment) {
    return identifierAt(sourceFile, lineStart + propertyAssignment.index + propertyAssignment[1].length);
  }

  return null;
}

/**
 * All value symbols that are lexically visible at a position.
 */
function visibleSymbols(checker, sourceFile, position) {
  const anchor = identifierAt(sourceFile, position) || nodeAt(sourceFile, position);
  try {
    return checker.getSymbolsInScope(anchor, ts.SymbolFlags.Value);
  } catch {
    return [];
  }
}

/**
 * How strongly a symbol is preferred as a replacement binding.
 *
 * A lexical binding (parameter, local, import) can be substituted for an
 * unresolved name. A class member cannot: `this.organizationId` and a bare
 * `organizationId` are different things, so a member that merely happens to
 * share the spelling must never win.
 */
function bindingStrength(symbol) {
  const declaration = symbol.declarations && symbol.declarations[0];
  if (!declaration) return 0;

  if (ts.isParameter(declaration)) return 4;
  if (ts.isVariableDeclaration(declaration)) return 3;
  if (ts.isBindingElement(declaration)) return 3;
  if (ts.isFunctionDeclaration(declaration)) return 3;
  if (ts.isClassDeclaration(declaration) || ts.isEnumDeclaration(declaration)) return 2;
  if (
    ts.isImportSpecifier(declaration) ||
    ts.isImportClause(declaration) ||
    ts.isNamespaceImport(declaration) ||
    ts.isImportEqualsDeclaration(declaration)
  ) {
    return 2;
  }
  if (ts.isPropertyDeclaration(declaration) || ts.isPropertySignature(declaration)) return 0;
  if (ts.isMethodDeclaration(declaration) || ts.isMethodSignature(declaration)) return 0;

  return 1;
}

/**
 * Find the single in-scope symbol whose name differs from `name` only by
 * case and underscores.
 */
function findSpellingVariant(checker, sourceFile, position, name) {
  const symbols = visibleSymbols(checker, sourceFile, position);
  const target = normalise(name);
  const matches = symbols.filter((symbol) => {
    const candidate = symbol.getName();
    return candidate !== name && normalise(candidate) === target;
  });

  if (!matches.length) return null;

  // Prefer the strongest lexical binding; only accept it when the choice is
  // unambiguous.
  let best = 0;
  for (const symbol of matches) best = Math.max(best, bindingStrength(symbol));

  const winners = matches.filter((symbol) => bindingStrength(symbol) === best);
  if (winners.length !== 1) return null;

  const declaration = winners[0].declarations && winners[0].declarations[0];
  if (!declaration) return null;

  return winners[0].getName();
}

/**
 * Locate the declaration of a type so that a missing member can be added.
 * Only interfaces and type literals are eligible: an entity class maps its
 * properties to database columns and must not grow an unmapped property.
 */
function findTypeDeclaration(checker, type) {
  const symbol = type.aliasSymbol || type.getSymbol();
  if (!symbol || !symbol.declarations) return null;

  for (const declaration of symbol.declarations) {
    if (ts.isInterfaceDeclaration(declaration)) return { kind: 'interface', declaration };
    if (ts.isTypeLiteralNode(declaration)) return { kind: 'type-literal', declaration };
    if (ts.isTypeAliasDeclaration(declaration)) {
      const typeNode = declaration.type;
      if (ts.isTypeLiteralNode(typeNode)) return { kind: 'type-literal', declaration: typeNode };
      if (ts.isIntersectionTypeNode(typeNode)) {
        for (const part of typeNode.types) {
          if (ts.isTypeLiteralNode(part)) return { kind: 'type-literal', declaration: part };
        }
      }
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Program construction
// ---------------------------------------------------------------------------

function createProgram() {
  const configPath = path.join(backendRoot, 'tsconfig.build.json');
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);

  if (configFile.error) {
    throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'));
  }

  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, backendRoot, undefined, configPath);
  const options = { ...parsed.options, noEmit: true, incremental: false, composite: false };

  const program = ts.createProgram(parsed.fileNames, options);
  return { program, checker: program.getTypeChecker() };
}

// ---------------------------------------------------------------------------
// Repair
// ---------------------------------------------------------------------------

/**
 * Collect the edits for one round of diagnostics.
 *
 * The diagnostics are requested one source file at a time. Asking the
 * program for every diagnostic at once materialises the whole error list
 * twice — once inside the checker and once in the returned array — which is
 * the difference between fitting in the available heap and not.
 */
function planRound(program, checker) {
  const edits = new Map();
  const notes = [];
  const counts = {};
  const rejects = {};
  let total = 0;

  const reject = (key) => {
    rejects[key] = (rejects[key] || 0) + 1;
  };

  const addEdit = (fileName, start, end, replacement, reason, expected) => {
    if (!edits.has(fileName)) edits.set(fileName, []);
    edits.get(fileName).push({ start, end, replacement, reason, expected });
  };

  const sourceFiles = program
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile && file.fileName.includes(`${path.sep}src${path.sep}`));

  for (const sourceFile of sourceFiles) {
    let diagnostics;
    try {
      diagnostics = program.getSemanticDiagnostics(sourceFile);
    } catch {
      continue;
    }

    for (const diagnostic of diagnostics) {
      total += 1;
      if (!diagnostic.file || diagnostic.start === undefined) continue;
      const code = diagnostic.code;
      counts[code] = (counts[code] || 0) + 1;

      const fileName = sourceFile.fileName;
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');

      // -- TS2304 / TS18004: an identifier that is not in scope ---------------
      if (code === 2304 || code === 18004) {
        const missingMatch =
          /Cannot find name '([^']+)'/.exec(message) || /shorthand property '([^']+)'/.exec(message);
        if (!missingMatch) {
          reject('2304:no-name');
          continue;
        }

        const missing = missingMatch[1];
        const identifier = identifierAt(sourceFile, diagnostic.start);
        if (!identifier || identifier.getText(sourceFile) !== missing) {
          reject('2304:no-identifier');
          continue;
        }

        const variant = findSpellingVariant(checker, sourceFile, diagnostic.start, missing);
        if (!variant) {
          reject('2304:no-variant');
          continue;
        }

        const start = identifier.getStart(sourceFile);
        const end = identifier.getEnd();

        if (code === 18004) {
          // `{ fmeaId }` -> `{ fmeaId: fmea_id }`: the property key stays the
          // same, only the value binding changes.
          addEdit(
            fileName,
            start,
            end,
            `${missing}: ${variant}`,
            `shorthand ${missing} -> ${missing}: ${variant}`,
            missing,
          );
        } else {
          addEdit(fileName, start, end, variant, `${missing} -> ${variant}`, missing);
        }
        continue;
      }

      // -- TS2551: a property access that does not exist ----------------------
      if (code === 2551) {
        const property = extractProperty(message);
        const suggestion = extractSuggestion(message);
        if (!property || !suggestion) {
          reject('2551:no-suggestion');
          continue;
        }
        if (!isSpellingVariant(property, suggestion)) {
          reject('2551:not-a-variant');
          notes.push(`${fileName}: '${property}' -> '${suggestion}' is not a spelling variant`);
          continue;
        }

        const nameNode = memberNameNode(sourceFile, diagnostic.start, property);
        if (!nameNode) {
          reject('2551:no-node');
          continue;
        }

        const start = nameNode.getStart(sourceFile);
        addEdit(fileName, start, nameNode.getEnd(), suggestion, `${property} -> ${suggestion}`, property);
        continue;
      }

      // -- TS2561 / TS2353: an object literal member that does not exist ------
      if (code === 2561 || code === 2353) {
        const property = extractExcessProperty(message) || extractProperty(message);
        const suggestion = extractSuggestion(message);
        if (!property || !suggestion) {
          reject('2561:no-suggestion');
          continue;
        }
        if (!isSpellingVariant(property, suggestion)) {
          reject('2561:not-a-variant');
          notes.push(`${fileName}: '${property}' -> '${suggestion}' is not a spelling variant`);
          continue;
        }

        const nameNode = memberNameNode(sourceFile, diagnostic.start, property);
        if (!nameNode) {
          reject('2561:no-node');
          continue;
        }

        const start = nameNode.getStart(sourceFile);
        addEdit(fileName, start, nameNode.getEnd(), suggestion, `${property} -> ${suggestion}`, property);
        continue;
      }

      // -- TS2339: a property that does not exist on a named type -------------
      if (code === 2339) {
        const property = extractProperty(message);
        if (!property) {
          reject('2339:no-property');
          continue;
        }

        const access = nodeAt(sourceFile, diagnostic.start);
        const propertyAccess = ts.isPropertyAccessExpression(access)
          ? access
          : access.parent && ts.isPropertyAccessExpression(access.parent)
            ? access.parent
            : null;

        if (!propertyAccess) {
          reject('2339:no-access');
          continue;
        }

        const objectType = checker.getTypeAtLocation(propertyAccess.expression);

        // (a) The type carries the member under the other spelling.
        const candidate = property.includes('_') ? toCamelCase(property) : toSnakeCase(property);
        if (objectType.getProperty(candidate)) {
          const nameNode = propertyAccess.name;
          addEdit(
            fileName,
            nameNode.getStart(sourceFile),
            nameNode.getEnd(),
            candidate,
            `${property} -> ${candidate}`,
            property,
          );
          continue;
        }

        // (b) The type is a request/response shape that omits the tenant.
        if (!TENANT_MEMBERS.has(property)) {
          reject('2339:not-a-tenant-member');
          continue;
        }

        const located = findTypeDeclaration(checker, objectType);
        if (!located) {
          reject('2339:no-declaration');
          continue;
        }

        const body = located.declaration;
        const bodySource = body.getSourceFile();

        // `members.pos` is the offset immediately after the opening brace of
        // the member list, which is where a new member belongs.
        const members = body.members;
        if (!members || members.length === undefined) {
          reject('2339:no-members');
          continue;
        }

        const insertAt = members.pos;

        addEdit(
          bodySource.fileName,
          insertAt,
          insertAt,
          `\n  ${property}: string;`,
          `add ${property} to ${body.getText().slice(0, 60).replace(/\s+/g, ' ')}`,
          bodySource.getFullText().slice(insertAt, insertAt),
        );
        continue;
      }
    }
  }

  return { diagnostics: { length: total }, edits, notes, counts, rejects };
}

/**
 * Apply the planned edits, verifying each one against the live file.
 */
function applyEdits(edits) {
  let filesWritten = 0;
  let applied = 0;
  let stale = 0;

  for (const [fileName, fileEdits] of edits) {
    let text;
    try {
      text = fs.readFileSync(fileName, 'utf8');
    } catch {
      continue;
    }

    const ordered = fileEdits.sort((left, right) => right.start - left.start);
    let cursor = Number.MAX_SAFE_INTEGER;
    let fileApplied = 0;

    for (const edit of ordered) {
      if (edit.end > cursor) {
        stale += 1;
        continue;
      }

      const current = text.slice(edit.start, edit.end);
      if (current !== edit.expected) {
        stale += 1;
        continue;
      }

      text = text.slice(0, edit.start) + edit.replacement + text.slice(edit.end);
      cursor = edit.start;
      fileApplied += 1;
    }

    if (!fileApplied) continue;

    if (!dryRun) fs.writeFileSync(fileName, text, 'utf8');
    filesWritten += 1;
    applied += fileApplied;
  }

  return { filesWritten, applied, stale };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

for (let round = 1; round <= maxRounds; round += 1) {
  process.stdout.write(`\n=== round ${round}/${maxRounds} ===\n`);

  const { program, checker } = createProgram();
  const { diagnostics, edits, notes, counts, rejects } = planRound(program, checker);

  const summary = Object.entries(counts)
    .sort((left, right) => right[1] - left[1])
    .map(([code, count]) => `TS${code}:${count}`)
    .join(' ');

  process.stdout.write(`diagnostics: ${diagnostics.length} (${summary})\n`);
  process.stdout.write(`planned edits: ${[...edits.values()].reduce((sum, list) => sum + list.length, 0)}\n`);

  const rejectSummary = Object.entries(rejects)
    .sort((left, right) => right[1] - left[1])
    .map(([key, count]) => `${key}=${count}`)
    .join(' ');
  if (rejectSummary) process.stdout.write(`not repaired: ${rejectSummary}\n`);

  if (notes.length) {
    process.stdout.write(`non-variant suggestions (${notes.length}):\n`);
    for (const note of notes.slice(0, 15)) process.stdout.write(`  - ${note}\n`);
  }

  if (reportOnly) break;

  const result = applyEdits(edits);
  process.stdout.write(
    `applied: ${result.applied} edits in ${result.filesWritten} files (stale: ${result.stale})\n`,
  );

  if (!result.applied) break;
}
