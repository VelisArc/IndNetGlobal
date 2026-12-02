#!/usr/bin/env node
/**
 * Reconciles camelCase / snake_case identifier drift in the backend sources
 * from a `tsc` error log.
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
 * reliably.
 *
 * This tool is the memory-light counterpart of `fix-type-errors.mjs`: it
 * never builds a `ts.Program`, it parses one file at a time. That matters
 * on a machine whose commit limit is already exhausted by other build
 * agents.
 *
 * The tool is deliberately conservative:
 *
 *  - A rename is only applied when the compiler itself proposed the
 *    replacement, or when exactly one binding in the *lexical scope* of the
 *    use differs from the unresolved name only by case and underscores.
 *  - The scope is resolved syntactically: parameters, block-level
 *    declarations, catch bindings and module-level imports of the enclosing
 *    scopes only. A sibling method's parameter can never be substituted.
 *  - Every edit is verified against the live file before it is written, so
 *    a concurrent modification can never corrupt a file.
 *  - A missing tenant member is added to an *interface* or *type literal*
 *    only. Entity classes are never rewritten, because a property that is
 *    not mapped to a column would silently diverge from the database.
 *
 * Usage:
 *   node scripts/fix-type-errors-from-log.mjs <tsc-output.log> [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const backendRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const sourceRoot = path.join(backendRoot, 'src');

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const logPath = argv.find((arg) => !arg.startsWith('--'));
const dryRun = argv.includes('--dry-run');

if (!logPath) {
  console.error('Usage: node scripts/fix-type-errors-from-log.mjs <tsc-output.log> [--dry-run]');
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

/** Normalised key used to compare two identifiers. */
const normalise = (value) => value.replace(/_/g, '').toLowerCase();

/** Read a text file, tolerating UTF-16 output from the Windows shell. */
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

/** Extract the type name from a "does not exist on type 'X'" message. */
function extractTypeName(message) {
  const match = /does not exist on type '([^']+)'/.exec(message);
  return match ? match[1] : null;
}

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

/**
 * Framework symbols that are used without an import.
 *
 * A DTO that declares `@IsBoolean()` but forgets to import `IsBoolean` from
 * `class-validator` fails to compile, and the same mistake repeats in every
 * module that adds validation. The mapping below lets the repair add the
 * missing import instead of leaving the file broken.
 */
const KNOWN_IMPORTS = {
  // class-validator
  IsString: 'class-validator',
  IsBoolean: 'class-validator',
  IsInt: 'class-validator',
  IsNumber: 'class-validator',
  IsFloat: 'class-validator',
  IsPositive: 'class-validator',
  IsNegative: 'class-validator',
  Min: 'class-validator',
  Max: 'class-validator',
  MinLength: 'class-validator',
  MaxLength: 'class-validator',
  Length: 'class-validator',
  ArrayMinSize: 'class-validator',
  ArrayMaxSize: 'class-validator',
  ArrayUnique: 'class-validator',
  IsArray: 'class-validator',
  IsOptional: 'class-validator',
  IsNotEmpty: 'class-validator',
  IsEmpty: 'class-validator',
  IsDefined: 'class-validator',
  IsUUID: 'class-validator',
  IsEnum: 'class-validator',
  IsDate: 'class-validator',
  IsDateString: 'class-validator',
  IsISO8601: 'class-validator',
  IsTime: 'class-validator',
  IsEmail: 'class-validator',
  IsUrl: 'class-validator',
  IsFQDN: 'class-validator',
  IsJSON: 'class-validator',
  IsDecimal: 'class-validator',
  IsMongoId: 'class-validator',
  IsCreditCard: 'class-validator',
  IsMobilePhone: 'class-validator',
  IsPhoneNumber: 'class-validator',
  IsRgbColor: 'class-validator',
  IsSemVer: 'class-validator',
  IsBase64: 'class-validator',
  IsByteLength: 'class-validator',
  IsLatLong: 'class-validator',
  IsMimeType: 'class-validator',
  IsBIC: 'class-validator',
  IsIBAN: 'class-validator',
  IsISBN: 'class-validator',
  IsISIN: 'class-validator',
  IsISSN: 'class-validator',
  IsJWT: 'class-validator',
  IsMACAddress: 'class-validator',
  IsCurrency: 'class-validator',
  IsHash: 'class-validator',
  IsStrongPassword: 'class-validator',
  IsTaxId: 'class-validator',
  IsEAN: 'class-validator',
  IsAlpha: 'class-validator',
  IsAlphanumeric: 'class-validator',
  Matches: 'class-validator',
  Contains: 'class-validator',
  IsIn: 'class-validator',
  ValidateNested: 'class-validator',
  ValidateIf: 'class-validator',
  Validate: 'class-validator',
  Allow: 'class-validator',
  Equals: 'class-validator',
  NotEquals: 'class-validator',
  IsInstance: 'class-validator',
  IsObject: 'class-validator',

  // class-transformer
  Type: 'class-transformer',
  Exclude: 'class-transformer',
  Expose: 'class-transformer',
  Transform: 'class-transformer',
  TransformFnParams: 'class-transformer',

  // @nestjs/common
  BadRequestException: '@nestjs/common',
  UnauthorizedException: '@nestjs/common',
  ForbiddenException: '@nestjs/common',
  NotFoundException: '@nestjs/common',
  ConflictException: '@nestjs/common',
  GoneException: '@nestjs/common',
  UnprocessableEntityException: '@nestjs/common',
  InternalServerErrorException: '@nestjs/common',
  HttpException: '@nestjs/common',
  Injectable: '@nestjs/common',
  Inject: '@nestjs/common',
  Optional: '@nestjs/common',
  Logger: '@nestjs/common',
  Module: '@nestjs/common',
  Controller: '@nestjs/common',
  Get: '@nestjs/common',
  Post: '@nestjs/common',
  Put: '@nestjs/common',
  Patch: '@nestjs/common',
  Delete: '@nestjs/common',
  Body: '@nestjs/common',
  Param: '@nestjs/common',
  Query: '@nestjs/common',
  Headers: '@nestjs/common',
  Request: '@nestjs/common',
  Res: '@nestjs/common',
  HttpCode: '@nestjs/common',
  HttpStatus: '@nestjs/common',
  UseGuards: '@nestjs/common',
  SetMetadata: '@nestjs/common',
  applyDecorators: '@nestjs/common',
  ValidationPipe: '@nestjs/common',
  UsePipes: '@nestjs/common',

  // @nestjs/swagger
  ApiTags: '@nestjs/swagger',
  ApiOperation: '@nestjs/swagger',
  ApiResponse: '@nestjs/swagger',
  ApiBearerAuth: '@nestjs/swagger',
  ApiQuery: '@nestjs/swagger',
  ApiParam: '@nestjs/swagger',
  ApiBody: '@nestjs/swagger',
  ApiProperty: '@nestjs/swagger',
  ApiPropertyOptional: '@nestjs/swagger',
  ApiExcludeEndpoint: '@nestjs/swagger',

  // @nestjs/typeorm
  TypeOrmModule: '@nestjs/typeorm',
  InjectRepository: '@nestjs/typeorm',
  Repository: '@nestjs/typeorm',

  // typeorm
  Like: 'typeorm',
  ILike: 'typeorm',
  In: 'typeorm',
  Not: 'typeorm',
  Between: 'typeorm',
  IsNull: 'typeorm',
  NotNull: 'typeorm',
  LessThan: 'typeorm',
  MoreThan: 'typeorm',
  LessThanOrEqual: 'typeorm',
  MoreThanOrEqual: 'typeorm',
  Raw: 'typeorm',
  Brackets: 'typeorm',
  DataSource: 'typeorm',
  EntityManager: 'typeorm',

  // misc
  randomUUID: 'crypto',
  createHash: 'crypto',
  randomBytes: 'crypto',
  timingSafeEqual: 'crypto',
};

// ---------------------------------------------------------------------------
// Scope analysis
// ---------------------------------------------------------------------------

/**
 * Collect the bindings that are lexically visible at `target`.
 *
 * The walk goes from the innermost scope outwards and the first binding of
 * a given name wins, which mirrors JavaScript shadowing rules: an inner
 * declaration hides an outer one, so the inner spelling is the correct
 * replacement.
 */
function collectBindings(sourceFile, target) {
  const bindings = new Map();
  const targetStart = target.getStart(sourceFile);

  const add = (name) => {
    if (!name || bindings.has(name)) return;
    bindings.set(name, name);
  };

  let node = target;

  while (node) {
    if (ts.isFunctionLike(node)) {
      for (const parameter of node.parameters) {
        if (ts.isIdentifier(parameter.name)) add(parameter.name.text);
        else {
          for (const element of parameter.name.elements) {
            if (ts.isBindingElement(element) && ts.isIdentifier(element.name)) add(element.name.text);
          }
        }
      }
    }

    if (ts.isBlock(node) || ts.isSourceFile(node) || ts.isCaseClause(node) || ts.isDefaultClause(node) || ts.isModuleBlock(node)) {
      for (const statement of node.statements || []) {
        if (ts.isVariableStatement(statement)) {
          for (const declaration of statement.declarationList.declarations) {
            if (!ts.isIdentifier(declaration.name)) continue;
            // A `let`/`const` that is declared after the use is in the
            // temporal dead zone and is a different error; a `var` is
            // hoisted, so it is always visible.
            const isBlockScoped = statement.declarationList.flags & ts.NodeFlags.BlockScoped;
            if (isBlockScoped && declaration.name.getStart(sourceFile) > targetStart) continue;
            add(declaration.name.text);
          }
        } else if (ts.isFunctionDeclaration(statement) && statement.name) {
          add(statement.name.text);
        } else if (ts.isClassDeclaration(statement) && statement.name) {
          add(statement.name.text);
        } else if (ts.isEnumDeclaration(statement) && statement.name) {
          add(statement.name.text);
        }
      }
    }

    if (ts.isCatchClause(node) && node.variableDeclaration && ts.isIdentifier(node.variableDeclaration.name)) {
      add(node.variableDeclaration.name.text);
    }

    node = node.parent;
  }

  // Module-level imports and declarations are visible everywhere in the
  // file.
  for (const statement of sourceFile.statements) {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause;
      if (!clause) continue;
      if (clause.name) add(clause.name.text);
      const named = clause.namedBindings;
      if (named && ts.isNamedImports(named)) {
        for (const specifier of named.elements) add(specifier.name.text);
      } else if (named && ts.isNamespaceImport(named)) {
        add(named.name.text);
      }
    } else if (ts.isImportEqualsDeclaration(statement) && ts.isIdentifier(statement.name)) {
      add(statement.name.text);
    }
  }

  return bindings;
}

/**
 * Add named imports to a file.
 *
 * The symbols are grouped per module so that a file that uses three
 * unimported `class-validator` decorators receives one clean import rather
 * than three overlapping edits. The full specifier text of the existing
 * elements is preserved, so an aliased import (`{ promises as fs }`) is
 * never rewritten.
 */
function planImportEdits(sourceFile, symbolsByModule) {
  const edits = [];

  for (const [moduleName, symbols] of symbolsByModule) {
    let target = null;
    let lastImport = null;

    for (const statement of sourceFile.statements) {
      if (!ts.isImportDeclaration(statement)) continue;
      if (!statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) continue;

      lastImport = statement;
      if (statement.moduleSpecifier.text !== moduleName) continue;

      const clause = statement.importClause;
      if (!clause) continue;

      const named = clause.namedBindings;
      if (named && ts.isNamedImports(named)) {
        const existing = new Set(
          named.elements.map((element) => element.name.text),
        );
        const missing = [...symbols].filter((symbol) => !existing.has(symbol));
        if (!missing.length) continue;

        const elements = named.elements;
        if (!elements.length) {
          edits.push({
            start: elements.pos,
            end: elements.pos,
            replacement: missing.join(', '),
            reason: `import ${missing.join(', ')} from ${moduleName}`,
          });
        } else {
          // Insert before the trailing comma of the list, not after it.
          const last = elements[elements.length - 1];
          edits.push({
            start: last.getEnd(),
            end: last.getEnd(),
            replacement: `, ${missing.join(', ')}`,
            reason: `import ${missing.join(', ')} from ${moduleName}`,
          });
        }
        target = true;
        break;
      }
    }

    if (target) continue;

    // No suitable named import list: add a new import declaration.
    const insertAt = lastImport ? lastImport.getEnd() : sourceFile.getStart(sourceFile);
    const replacement = lastImport
      ? `\nimport { ${[...symbols].join(', ')} } from '${moduleName}';`
      : `import { ${[...symbols].join(', ')} } from '${moduleName}';\n`;

    edits.push({
      start: insertAt,
      end: insertAt,
      replacement,
      reason: `import ${[...symbols].join(', ')} from ${moduleName}`,
    });
  }

  return edits;
}

/**
 * The single visible binding whose name differs from `name` only by case
 * and underscores.
 */
function findSpellingVariant(sourceFile, target, name) {
  const bindings = collectBindings(sourceFile, target);
  const targetKey = normalise(name);
  const matches = [...bindings.keys()].filter((candidate) => candidate !== name && normalise(candidate) === targetKey);

  if (matches.length !== 1) return null;
  return matches[0];
}

// ---------------------------------------------------------------------------
// AST navigation
// ---------------------------------------------------------------------------

/** The innermost node that contains `position`. */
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

/** The identifier that starts at, or immediately contains, `position`. */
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
 * The member name of an object literal entry or a property access at a
 * position.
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

  return null;
}

// ---------------------------------------------------------------------------
// Type declaration index
// ---------------------------------------------------------------------------

/**
 * Index the interfaces, type literals and classes declared in the tree so
 * that a missing member can be added to the right declaration.
 */
function buildTypeIndex() {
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

      const source = ts.createSourceFile(
        full,
        readTextFile(full),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS,
      );

      const visit = (node) => {
        if (ts.isInterfaceDeclaration(node)) {
          register(index, node.name.text, full, node, node.members, 'interface');
        } else if (ts.isTypeAliasDeclaration(node) && ts.isTypeLiteralNode(node.type)) {
          register(index, node.name.text, full, node.type, node.type.members, 'type-literal');
        } else if (ts.isClassDeclaration(node) && node.name) {
          register(index, node.name.text, full, node, node.members, 'class');
        }
        node.forEachChild(visit);
      };

      source.forEachChild(visit);
    }
  };

  walk(sourceRoot);
  return index;
}

function register(index, name, file, declaration, members, kind) {
  if (!name || index.has(name)) return;

  const propertyNames = new Set();
  for (const member of members) {
    if (!member.name) continue;
    if (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name) || ts.isNumericLiteral(member.name)) {
      propertyNames.add(member.name.text);
    }
  }

  index.set(name, { name, file, declaration, members, kind, propertyNames });
}

// ---------------------------------------------------------------------------
// Error parsing
// ---------------------------------------------------------------------------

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

console.log(`parsed ${errors.length} errors from ${path.basename(logPath)}`);

const typeIndex = buildTypeIndex();

// ---------------------------------------------------------------------------
// Repair
// ---------------------------------------------------------------------------

const editsByFile = new Map();
const report = { fixed: 0, skipped: 0, unresolved: [] };
const sourceCache = new Map();

function loadSource(relativePath) {
  const absolute = path.join(backendRoot, relativePath);
  if (sourceCache.has(absolute)) return sourceCache.get(absolute);

  if (!fs.existsSync(absolute)) {
    sourceCache.set(absolute, null);
    return null;
  }

  const parsed = ts.createSourceFile(
    absolute,
    readTextFile(absolute),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  const entry = { absolute, source: parsed, text: parsed.getFullText() };
  sourceCache.set(absolute, entry);
  return entry;
}

function recordEdit(file, start, end, replacement, reason, expected) {
  if (!editsByFile.has(file)) editsByFile.set(file, []);
  editsByFile.get(file).push({ start, end, replacement, reason, expected });
}

function lineOffsets(text) {
  const offsets = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') offsets.push(index + 1);
  }
  return offsets;
}

for (const error of errors) {
  const entry = loadSource(error.file);
  if (!entry) {
    report.skipped += 1;
    continue;
  }

  const { absolute, source, text } = entry;
  const offsets = lineOffsets(text);
  const offset = offsets[error.line - 1] + error.column - 1;

  if (offset < 0 || offset > text.length) {
    report.skipped += 1;
    continue;
  }

  // -- TS2304 / TS18004: an identifier that is not in scope -----------------
  if (error.code === 'TS2304' || error.code === 'TS18004') {
    const missingMatch =
      /Cannot find name '([^']+)'/.exec(error.message) || /shorthand property '([^']+)'/.exec(error.message);
    if (!missingMatch) {
      report.skipped += 1;
      continue;
    }

    const missing = missingMatch[1];
    const identifier = identifierAt(source, offset);
    if (!identifier || identifier.getText(source) !== missing) {
      report.skipped += 1;
      continue;
    }

    // A framework symbol that was used without importing it is repaired by
    // adding the import, not by renaming the use.
    const moduleName = KNOWN_IMPORTS[missing];
    if (moduleName) {
      const importEdits = planImportEdits(source, new Map([[moduleName, new Set([missing])]]));
      if (!importEdits.length) {
        report.skipped += 1;
        continue;
      }

      for (const importEdit of importEdits) {
        recordEdit(
          absolute,
          importEdit.start,
          importEdit.end,
          importEdit.replacement,
          importEdit.reason,
          text.slice(importEdit.start, importEdit.end),
        );
      }
      report.fixed += 1;
      continue;
    }

    const variant = findSpellingVariant(source, identifier, missing);
    if (!variant) {
      report.unresolved.push(`${error.file}(${error.line}) ${missing}: no unique in-scope variant`);
      report.skipped += 1;
      continue;
    }

    const start = identifier.getStart(source);
    const end = identifier.getEnd();

    if (error.code === 'TS18004') {
      recordEdit(
        absolute,
        start,
        end,
        `${missing}: ${variant}`,
        `shorthand ${missing} -> ${missing}: ${variant}`,
        missing,
      );
    } else {
      recordEdit(absolute, start, end, variant, `${missing} -> ${variant}`, missing);
    }
    report.fixed += 1;
    continue;
  }

  // -- TS2551: a property access that does not exist -----------------------
  if (error.code === 'TS2551') {
    const property = extractProperty(error.message);
    const suggestion = extractSuggestion(error.message);
    if (!property || !suggestion) {
      report.skipped += 1;
      continue;
    }
    if (!isSpellingVariant(property, suggestion)) {
      report.unresolved.push(`${error.file}(${error.line}) '${property}' -> '${suggestion}' is not a spelling variant`);
      report.skipped += 1;
      continue;
    }

    const nameNode = memberNameNode(source, offset, property);
    if (!nameNode) {
      report.skipped += 1;
      continue;
    }

    recordEdit(absolute, nameNode.getStart(source), nameNode.getEnd(), suggestion, `${property} -> ${suggestion}`, property);
    report.fixed += 1;
    continue;
  }

  // -- TS2561 / TS2353: an object literal member that does not exist -------
  if (error.code === 'TS2561' || error.code === 'TS2353') {
    const property = extractExcessProperty(error.message) || extractProperty(error.message);
    const suggestion = extractSuggestion(error.message);
    if (!property || !suggestion) {
      report.skipped += 1;
      continue;
    }
    if (!isSpellingVariant(property, suggestion)) {
      report.unresolved.push(`${error.file}(${error.line}) '${property}' -> '${suggestion}' is not a spelling variant`);
      report.skipped += 1;
      continue;
    }

    const nameNode = memberNameNode(source, offset, property);
    if (!nameNode) {
      report.skipped += 1;
      continue;
    }

    recordEdit(absolute, nameNode.getStart(source), nameNode.getEnd(), suggestion, `${property} -> ${suggestion}`, property);
    report.fixed += 1;
    continue;
  }

  // -- TS2339: a property that does not exist on a named type ---------------
  if (error.code === 'TS2339') {
    const property = extractProperty(error.message);
    const typeName = extractTypeName(error.message);
    if (!property || !typeName) {
      report.skipped += 1;
      continue;
    }

    const located = typeIndex.get(typeName);
    if (!located) {
      report.unresolved.push(`${error.file}(${error.line}) type '${typeName}' is not declared in the tree`);
      report.skipped += 1;
      continue;
    }

    // (a) The type carries the member under the other spelling.
    const candidate = property.includes('_') ? toCamelCase(property) : toSnakeCase(property);
    if (located.propertyNames.has(candidate)) {
      const access = nodeAt(source, offset);
      const propertyAccess = ts.isPropertyAccessExpression(access)
        ? access
        : access.parent && ts.isPropertyAccessExpression(access.parent)
          ? access.parent
          : null;

      if (!propertyAccess) {
        report.skipped += 1;
        continue;
      }

      recordEdit(
        absolute,
        propertyAccess.name.getStart(source),
        propertyAccess.name.getEnd(),
        candidate,
        `${property} -> ${candidate}`,
        property,
      );
      report.fixed += 1;
      continue;
    }

    // (b) The type is a request/response shape that omits the tenant.
    if (!TENANT_MEMBERS.has(property) || located.kind === 'class') {
      report.unresolved.push(`${error.file}(${error.line}) '${typeName}.${property}'`);
      report.skipped += 1;
      continue;
    }

    const ownerEntry = loadSource(path.relative(backendRoot, located.file).replace(/\\/g, '/'));
    if (!ownerEntry) {
      report.skipped += 1;
      continue;
    }

    const insertAt = located.members.pos;
    recordEdit(
      located.file,
      insertAt,
      insertAt,
      `\n  ${property}: string;`,
      `add ${property} to ${typeName}`,
      ownerEntry.text.slice(insertAt, insertAt),
    );
    report.fixed += 1;
    continue;
  }

  report.skipped += 1;
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

let filesWritten = 0;
let editsApplied = 0;
let editsStale = 0;

for (const [file, edits] of editsByFile.entries()) {
  let result;
  try {
    result = fs.readFileSync(file, 'utf8');
  } catch {
    continue;
  }

  const ordered = edits.sort((left, right) => right.start - left.start);
  let cursor = Number.MAX_SAFE_INTEGER;
  let applied = 0;

  for (const edit of ordered) {
    if (edit.end > cursor) {
      editsStale += 1;
      continue;
    }

    const current = result.slice(edit.start, edit.end);
    if (current !== edit.expected) {
      // The text at this offset changed since the compiler log was produced.
      editsStale += 1;
      continue;
    }

    result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
    cursor = edit.start;
    applied += 1;
  }

  if (!applied) continue;

  if (!dryRun) fs.writeFileSync(file, result, 'utf8');
  filesWritten += 1;
  editsApplied += applied;
}

console.log(`files touched: ${filesWritten}`);
console.log(`edits applied: ${editsApplied}`);
console.log(`edits stale: ${editsStale}`);
console.log(`edits skipped: ${report.skipped}`);
if (report.unresolved.length) {
  console.log(`unresolved (${report.unresolved.length}):`);
  for (const item of report.unresolved.slice(0, 40)) console.log(`  - ${item}`);
  if (report.unresolved.length > 40) console.log(`  ... ${report.unresolved.length - 40} more`);
}
