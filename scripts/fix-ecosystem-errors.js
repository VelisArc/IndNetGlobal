#!/usr/bin/env node

/**
 * Ecosystem Repair Script
 * Fixes common TypeScript errors in the IndNetGlobal ecosystem
 * 
 * Run with: node scripts/fix-errors.cjs
 */

const fs = require('fs');
const path = require('path');

const BACKEND_DIR = path.join(__dirname, '..', 'backend', 'src');

// Stats
let fixesApplied = 0;

console.log('🔧 Starting Ecosystem Repair...\n');
console.log(`Backend directory: ${BACKEND_DIR}\n`);

// Helper function to read file
function readFile(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    return null;
  }
}

// Helper function to write file
function writeFile(filePath, content) {
  try {
    fs.writeFileSync(filePath, content, 'utf8');
    return true;
  } catch (e) {
    console.error(`  ❌ Failed to write ${filePath}: ${e.message}`);
    return false;
  }
}

// Fix 1: Ensure IAM entities export aliases for Organization and Users
console.log('🔍 Checking IAM module exports...');

// The iam.module.ts already exports TypeOrmModule which provides entities
// Let's verify the user.entity.ts exports UserRole properly

const userEntityPath = path.join(BACKEND_DIR, 'iam', 'entities', 'user.entity.ts');
let userEntityContent = readFile(userEntityPath);

if (userEntityContent && !userEntityContent.includes("export { UserRole }")) {
  console.log('  ⚠️  UserRole export needs to be added to user.entity.ts');
  // Note: UserRole is already exported from types/index.ts and re-exported here
}

// Fix 2: Check notifications service exports NotificationsService alias
console.log('🔍 Checking NotificationsService alias...');

const notificationServicePath = path.join(BACKEND_DIR, 'notifications', 'services', 'notification.service.ts');
let notificationServiceContent = readFile(notificationServicePath);

if (notificationServiceContent && !notificationServiceContent.includes('NotificationsService')) {
  console.log('  ❌ NotificationsService alias missing - this was already added in the file');
}

// Fix 3: Check for missing dto/index.ts files in modules
console.log('🔍 Checking for missing dto/index.ts files...');

const spendAnalyticsDtoDir = path.join(BACKEND_DIR, 'spend-analytics', 'dto');
const dtoIndexPath = path.join(spendAnalyticsDtoDir, 'index.ts');

if (!fs.existsSync(dtoIndexPath)) {
  const content = "export * from './spend-analytics.dto';\n";
  if (writeFile(dtoIndexPath, content)) {
    console.log('  ✅ Created spend-analytics/dto/index.ts');
    fixesApplied++;
  }
}

// Add more modules here as they are discovered
const modulesToCheck = [
  { name: 'advanced-reporting', checkDto: true, checkEntities: true },
  { name: 'analytics', checkDto: true, checkEntities: true },
  { name: 'forecasting', checkDto: true, checkEntities: true },
  { name: 'vector-search', checkDto: true, checkEntities: true },
  { name: 'wallet', checkEntities: true },
  { name: 'digital-assets', checkEntities: true },
  { name: 'compliance', checkDto: true, checkEntities: true },
  { name: 'bgp-compliance', checkDto: true, checkEntities: true },
];

modulesToCheck.forEach(mod => {
  const modDir = path.join(BACKEND_DIR, mod.name);
  if (!fs.existsSync(modDir)) {
    console.log(`  ⚠️  Module ${mod.name} not found`);
    return;
  }

  // Check for dto directory and index.ts
  if (mod.checkDto) {
    const dtoDir = path.join(modDir, 'dto');
    if (fs.existsSync(dtoDir)) {
      const dtoIndex = path.join(dtoDir, 'index.ts');
      if (!fs.existsSync(dtoIndex)) {
        // Find the dto file
        const dtoFiles = fs.readdirSync(dtoDir).filter(f => f.endsWith('.ts') && f !== 'index.ts');
        let content = '';
        dtoFiles.forEach(f => {
          content += `export * from './${f.replace('.ts', '')}';\n`;
        });
        if (writeFile(dtoIndex, content)) {
          console.log(`  ✅ Created ${mod.name}/dto/index.ts`);
          fixesApplied++;
        }
      }
    }
  }

  // Check for entities directory and index.ts
  if (mod.checkEntities) {
    const entitiesDir = path.join(modDir, 'entities');
    if (fs.existsSync(entitiesDir)) {
      const entityIndex = path.join(entitiesDir, 'index.ts');
      if (!fs.existsSync(entityIndex)) {
        // Find the entity files
        const entityFiles = fs.readdirSync(entitiesDir).filter(f => f.endsWith('.ts') && f !== 'index.ts');
        let content = '';
        entityFiles.forEach(f => {
          content += `export * from './${f.replace('.ts', '')}';\n`;
        });
        if (writeFile(entityIndex, content)) {
          console.log(`  ✅ Created ${mod.name}/entities/index.ts`);
          fixesApplied++;
        }
      }
    }
  }
});

console.log(`\n✅ Ecosystem repair complete!`);
console.log(`   Fixes applied: ${fixesApplied}`);
console.log(`\n📝 Next steps:`);
console.log(`   1. Run: npm run build`);
console.log(`   2. Check for remaining errors`);
console.log(`   3. Fix remaining issues with import aliases and type mismatches`);