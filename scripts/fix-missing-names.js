// Fixes TS2304/TS2552 "Cannot find name 'X'" by adding the missing import:
//  - known @nestjs/*, typeorm, @nestjs/swagger, class-validator, class-transformer,
//    @nestjs/schedule symbols get added to the matching import statement
//  - repo-local classes/enums get imported from the file that exports them
// Usage: node scripts/fix-missing-names.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'backend', 'src');

const PACKAGES = {
  '@nestjs/common': new Set([
    'Injectable', 'Logger', 'Inject', 'CanActivate', 'ExecutionContext', 'Module',
    'NotFoundException', 'BadRequestException', 'ForbiddenException', 'ConflictException',
    'UnauthorizedException', 'HttpException', 'UnprocessableEntityException', 'NotImplementedException',
    'InternalServerErrorException', 'ServiceUnavailableException', 'GatewayTimeoutException',
    'RequestTimeoutException', 'PayloadTooLargeException', ' GoneException', 'MethodNotAllowedException',
    'Global', 'Controller', 'Get', 'Post', 'Put', 'Patch', 'Delete', 'Body', 'Param', 'Query',
    'Headers', 'Req', 'Res', 'HttpCode', 'HttpStatus', 'UseGuards', 'UseInterceptors', 'UsePipes',
    'UseFilters', 'ValidationPipe', 'ParseIntPipe', 'ParseUUIDPipe', 'ParseBoolPipe', 'ParseArrayPipe',
    'ParseFilePipe', 'UploadedFile', 'UploadedFiles', 'StreamableFile', 'Header', 'Redirect',
    'Sse', 'MessageEvent', 'ExecutionContext', 'UnauthorizedException', 'CACHE_MANAGER', 'Inject',
  ]),
  'typeorm': new Set([
    'Entity', 'Repository', 'DataSource', 'PrimaryColumn', 'PrimaryGeneratedColumn', 'Column',
    'CreateDateColumn', 'UpdateDateColumn', 'DeleteDateColumn', 'VersionColumn', 'ViewEntity', 'ViewColumn',
    'ManyToOne', 'OneToMany', 'ManyToMany', 'OneToOne', 'JoinColumn', 'JoinTable', 'RelationId',
    'Index', 'Unique', 'Check', 'Transaction', 'TransactionManager', 'EntityManager', 'EntitySchema',
    'In', 'Not', 'LessThan', 'LessThanOrEqual', 'MoreThan', 'MoreThanOrEqual', 'Equal', 'Like', 'ILike',
    'Between', 'IsNull', 'Any', 'ArrayContains', 'Json', 'Raw', 'FindOperator', 'ObjectLiteral',
    'DeepPartial', 'SaveOptions', 'FindManyOptions', 'FindOneOptions', 'SelectQueryBuilder',
  ]),
  '@nestjs/swagger': new Set([
    'ApiTags', 'ApiOperation', 'ApiResponse', 'ApiQuery', 'ApiParam', 'ApiProperty', 'ApiPropertyOptional',
    'ApiBearerAuth', 'ApiBody', 'ApiHeader', 'ApiConsumes', 'ApiProduces', 'ApiExcludeEndpoint',
    'ApiOkResponse', 'ApiCreatedResponse', 'ApiNotFoundResponse', 'ApiBadRequestResponse',
    'ApiForbiddenResponse', 'ApiUnauthorizedResponse', 'ApiInternalServerErrorResponse',
    'ApiNoContentResponse', 'ApiConflictResponse', 'ApiTooManyRequestsResponse', 'ApiUnprocessableEntityResponse',
    'ApiExtraModels', 'ApiSchema', 'PartialType', 'OmitType', 'PickType', 'IntersectionType', 'ApiSecurity',
  ]),
  'class-validator': new Set([
    'IsString', 'IsNumber', 'IsInt', 'IsBoolean', 'IsDate', 'IsDateString', 'IsUrl', 'IsEmail', 'IsUUID',
    'IsEnum', 'IsArray', 'IsObject', 'IsOptional', 'IsNotEmpty', 'IsNotEmpty', 'IsPositive', 'IsNegative',
    'Min', 'Max', 'MinLength', 'MaxLength', 'Length', 'Matches', 'ValidateNested', 'IsIn', 'IsDefined',
    'IsPhoneNumber', 'IsISO8601', 'IsJSON', 'IsBase64', 'IsCurrency', 'IsDecimal', 'IsLatitude',
    'IsLongitude', 'IsTimeZone', 'IsBoolean', 'ValidateIf', 'IsEmpty', 'IsInstance', 'IsNumberString',
    'Validate', 'ValidateBy', 'registerDecorator', 'isDefined', 'isNumberString', 'IsIPv4',
  ]),
  'class-transformer': new Set(['Type', 'Transform', 'Expose', 'Exclude', 'TypeHelpOptions', 'plainToInstance', 'instanceToPlain']),
  '@nestjs/schedule': new Set(['Cron', 'CronExpression', 'SchedulerRegistry', 'Interval', 'Timeout', 'Schedule']),
};

// repo-wide symbol index (class/enum/interface/const) -> [files]
const symbolIndex = new Map();
(function indexSymbols() {
  const stack = [SRC];
  while (stack.length) {
    const dir = stack.pop();
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(p); continue; }
      if (!/\.ts$/.test(e.name) || /\.spec\.ts$/.test(e.name)) continue;
      const s = fs.readFileSync(p, 'utf8');
      const re = /export\s+(?:abstract\s+)?(?:class|enum|interface|const|type|function)\s+(\w+)/g;
      let m;
      while ((m = re.exec(s))) {
        if (!symbolIndex.has(m[1])) symbolIndex.set(m[1], []);
        symbolIndex.get(m[1]).push(p);
      }
    }
  }
})();

// collect errors
const lines = fs.readFileSync(path.join(ROOT, 'current-tsc-errors.txt'), 'utf8')
  .split(/\r?\n/).filter((x) => /error TS(2304|2552):/.test(x));
const byFile = new Map();
for (const x of lines) {
  const m = /^backend\/(src\/[^(]+)\((\d+),(\d+)\): error TS(?:2304|2552): Cannot find name '([^']+)'/.exec(x);
  if (!m) continue;
  const file = m[1];
  if (!byFile.has(file)) byFile.set(file, new Map());
  byFile.get(file).set(m[4], Number(m[2]));
}

function specToRel(fromFile, target) {
  let rel = path.relative(path.dirname(path.join(ROOT, 'backend', fromFile)), target).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

let added = 0;
for (const [file, names] of byFile) {
  const abs = path.join(ROOT, 'backend', file);
  let src;
  try { src = fs.readFileSync(abs, 'utf8'); } catch { continue; }
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  let changed = false;

  for (const [name, lineNo] of names) {
    if (src.includes(`class ${name}`) || src.includes('enum ' + name) || src.includes('interface ' + name)) continue;
    // 1. known package symbol
    let pkg = null;
    for (const [p, set] of Object.entries(PACKAGES)) if (set.has(name)) { pkg = p; break; }
    if (pkg) {
      const importRe = new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*['"]${pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`, 'm');
      const m = src.match(importRe);
      if (m) {
        if (new RegExp('\\b' + name + '\\b').test(m[1])) continue;
        const namesList = m[1].split(',').map((s) => s.trim()).filter(Boolean);
        namesList.push(name);
        const replacement = `import { ${namesList.join(', ')} } from '${pkg}'`;
        src = src.replace(importRe, replacement);
        changed = true; added++;
      } else {
        // add a fresh import right after the last leading import
        const importStmt = `import { ${name} } from '${pkg}';`;
        const lastImport = findLastImportIndex(src);
        src = insertLine(src, lastImport, importStmt);
        changed = true; added++;
      }
      continue;
    }
    // 2. repo-local symbol
    const files = symbolIndex.get(name);
    if (files && files.length) {
      // prefer same-module file
      const module = file.split('/')[1];
      const sameModule = files.find((f) => f.includes(path.sep + module + path.sep));
      const target = sameModule || files[0];
      const rel = specToRel(file, target);
      if (src.includes(`from '${rel}'`) || src.includes(`from "${rel}"`)) continue;
      const importStmt = `import { ${name} } from '${rel}';`;
      const lastImport = findLastImportIndex(src);
      src = insertLine(src, lastImport, importStmt);
      changed = true; added++;
    }
  }
  if (changed) fs.writeFileSync(abs, src);
}
console.log('missing-name imports added:', added);

function findLastImportIndex(src) {
  const re = /^import[\s\S]*?;$/gm;
  let last = 0, m;
  while ((m = re.exec(src))) last = m.index + m[0].length;
  if (last > 0) {
    const before = src.slice(0, last);
    return before.split(/\r?\n/).length - 1;
  }
  return 0;
}

function insertLine(src, afterLine, stmt) {
  const lines = src.split(/\r?\n/);
  lines.splice(afterLine + 1, 0, stmt);
  return lines.join('\n');
}