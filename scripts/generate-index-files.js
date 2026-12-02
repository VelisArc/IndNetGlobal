#!/usr/bin/env node

/**
 * Auto-generates missing index.ts files for entities and dto directories
 */

const fs = require('fs');
const path = require('path');

const BACKEND_DIR = 'C:\\Users\\MANOJ\\Downloads\\IndNetGlobal\\backend\\src';

function findMissingIndexFiles(baseDir) {
  const modulesWithEntities = [];
  const modulesWithDto = [];
  
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const fullPath = path.join(dir, entry.name);
        
        if (entry.name === 'entities') {
          const indexFile = path.join(fullPath, 'index.ts');
          if (!fs.existsSync(indexFile)) {
            modulesWithEntities.push(fullPath);
          }
        }
        
        if (entry.name === 'dto') {
          const indexFile = path.join(fullPath, 'index.ts');
          if (!fs.existsSync(indexFile)) {
            modulesWithDto.push(fullPath);
          }
        }
        
        walk(fullPath);
      }
    }
  }
  
  walk(baseDir);
  return { modulesWithEntities, modulesWithDto };
}

const { modulesWithEntities, modulesWithDto } = findMissingIndexFiles(BACKEND_DIR);

console.log('Modules missing entities/index.ts:', modulesWithEntities.length);
console.log('Modules missing dto/index.ts:', modulesWithDto.length);

modulesWithEntities.forEach(dir => {
  const entityFiles = fs.readdirSync(dir)
    .filter(f => f.endsWith('.ts') && f !== 'index.ts')
    .map(f => f.replace('.ts', ''));
  
  let content = '';
  entityFiles.forEach(f => {
    content += "export * from './" + f + "';\n";
  });
  
  fs.writeFileSync(path.join(dir, 'index.ts'), content);
  console.log('Created:', path.join(dir, 'index.ts').replace(BACKEND_DIR, ''));
});

modulesWithDto.forEach(dir => {
  const dtoFiles = fs.readdirSync(dir)
    .filter(f => f.endsWith('.ts') && f !== 'index.ts')
    .map(f => f.replace('.ts', ''));
  
  let content = '';
  dtoFiles.forEach(f => {
    content += "export * from './" + f + "';\n";
  });
  
  fs.writeFileSync(path.join(dir, 'index.ts'), content);
  console.log('Created:', path.join(dir, 'index.ts').replace(BACKEND_DIR, ''));
});

console.log('\nDone!');