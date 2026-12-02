'use client';

import React, { useState } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';

export interface TreeNode {
  id: string;
  label: string;
  children?: TreeNode[];
  disabled?: boolean;
}

interface TreeViewProps {
  nodes: TreeNode[];
  /** Controlled selection. */
  selectedId?: string | null;
  onSelect?: (node: TreeNode) => void;
  /** Ids expanded on first render. */
  defaultExpandedIds?: string[];
  className?: string;
  emptyMessage?: string;
}

interface TreeItemProps {
  node: TreeNode;
  depth?: number;
  selectedId?: string | null;
  expandedIds: Set<string>;
  toggle: (id: string) => void;
  onSelect?: (node: TreeNode) => void;
}

export function TreeView({
  nodes,
  selectedId = null,
  onSelect,
  defaultExpandedIds = [],
  className = '',
  emptyMessage = 'No items',
}: TreeViewProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set(defaultExpandedIds));

  const toggle = (id: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!nodes.length) {
    return <div className={`py-6 text-center text-sm text-text-muted ${className}`}>{emptyMessage}</div>;
  }

  return (
    <ul role="tree" className={`text-sm ${className}`}>
      {nodes.map((node) => (
        <TreeItem
          key={node.id}
          node={node}
          selectedId={selectedId}
          expandedIds={expandedIds}
          toggle={toggle}
          onSelect={onSelect}
        />
      ))}
    </ul>
  );
}

function TreeItem({ node, depth = 0, selectedId, expandedIds, toggle, onSelect }: TreeItemProps) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const expanded = expandedIds.has(node.id);
  const selected = selectedId === node.id;

  return (
    <li role="treeitem" aria-expanded={hasChildren ? expanded : undefined} aria-selected={selected}>
      <div
        className={`flex cursor-pointer items-center gap-1 rounded px-2 py-1.5 transition-colors ${
          selected ? 'bg-primary-50 font-medium text-primary-700' : 'text-text hover:bg-surface-hover'
        } ${node.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={() => {
          if (node.disabled) return;
          if (hasChildren) toggle(node.id);
          onSelect?.(node);
        }}
      >
        {hasChildren ? (
          expanded ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-text-light" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-text-light" />
          )
        ) : (
          <span className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{node.label}</span>
      </div>
      {hasChildren && expanded && (
        <ul role="group">
          {node.children!.map((child) => (
            <TreeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              expandedIds={expandedIds}
              toggle={toggle}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
