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
    <div className="flex border-b border-border-light gap-0">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-all duration-200 ${
            activeTab === tab.id
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-text-muted hover:text-text hover:border-border-dark'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
