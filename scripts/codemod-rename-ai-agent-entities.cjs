#!/usr/bin/env node
/**
 * codemod-rename-ai-agent-entities.cjs
 *
 * The ai-agent-orchestration entity file was split into one file per entity
 * (see backend/src/ai-agent-orchestration/entities/*). The service, DTOs and
 * controller still import the pre-split names. This codemod rewrites those
 * references to the split-file names.
 *
 * Usage: node scripts/codemod-rename-ai-agent-entities.cjs [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const ENTITY_MAP = {
  AiAgentEntity: 'AiAgent',
  AgentExecutionEntity: 'AiAgentExecution',
  AgentWorkflowEntity: 'AiAgentWorkflow',
  WorkflowExecutionEntity: 'AiAgentWorkflowExecution',
  AgentMemoryEntity: 'AiAgentMemory',
  AgentToolEntity: 'AiAgentTool',
  AgentConversationEntity: 'AiAgentConversation',
  AgentMessageEntity: 'AiAgentMessage',
  AgentTemplateEntity: 'AiAgentTemplate',
  AgentAnalyticsEntity: 'AiAgentAnalytics',
};

const ENUM_MAP = {
  AgentType: 'AiAgentType',
  AgentStatus: 'AiAgentStatus',
  AgentCapability: 'AiAgentCapability',
  ExecutionStatus: 'AiAgentExecutionStatus',
  WorkflowStatus: 'AiAgentWorkflowStatus',
  WorkflowExecutionStatus: 'AiAgentWorkflowExecutionStatus',
  MemoryType: 'AiAgentMemoryType',
  ToolType: 'AiAgentToolType',
  ConversationStatus: 'AiAgentConversationStatus',
  MessageRole: 'AiAgentMessageRole',
};

const ROOTS = [
  'backend/src/ai-agent-orchestration/services',
  'backend/src/ai-agent-orchestration/controllers',
  'backend/src/ai-agent-orchestration/dto',
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (/\.ts$/.test(entry.name)) out.push(p);
  }
  return out;
}

const dryRun = process.argv.includes('--dry-run');
let files = 0;
let replacements = 0;

for (const root of ROOTS) {
  for (const file of walk(root)) {
    let src = fs.readFileSync(file, 'utf8');
    const before = src;

    for (const [from, to] of Object.entries({ ...ENTITY_MAP, ...ENUM_MAP })) {
      const re = new RegExp(`\\b${from}\\b`, 'g');
      const hits = (src.match(re) || []).length;
      if (hits) {
        src = src.replace(re, to);
        replacements += hits;
      }
    }

    // Entity imports now come from the barrel rather than the old single file.
    src = src.replace(/from '(\.\.\/)+entities\/ai-agent\.entity'/g, "from '../entities'");

    if (src !== before) {
      files++;
      if (!dryRun) fs.writeFileSync(file, src, 'utf8');
      console.log(`${dryRun ? 'would patch' : 'patched'} ${path.relative(process.cwd(), file)}`);
    }
  }
}

console.log(`\n${dryRun ? 'DRY RUN: ' : ''}${files} files, ${replacements} identifier replacements`);