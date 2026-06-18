'use client';

import React from 'react';

interface Tab {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (id: string) => void;
}

export function Tabs({ tabs, activeTab, onChange }: TabsProps) {
  return (
    <div className="flex border-b border-border-light gap-0" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => onChange(tab.id)}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-all duration-200 ${
            activeTab === tab.id
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-text-muted hover:text-text hover:border-border-dark'
          }`}
        >
          {tab.label}
          {tab.count != null && (
            <span className="ml-1.5 inline-flex items-center justify-center rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
