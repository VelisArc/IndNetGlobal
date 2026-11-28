import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: boolean;
  hover?: boolean;
  variant?: 'default' | 'premium' | 'glass' | 'dark';
  onClick?: () => void;
}

export function Card({ children, className = '', padding = true, hover = false, variant = 'default', onClick }: CardProps) {
  const variants = {
    default: 'bg-white rounded-md border border-slate-200',
    premium: 'bg-white rounded-md border border-slate-300',
    glass: 'bg-white/90 backdrop-blur-sm rounded-md border border-slate-200',
    dark: 'bg-slate-900 rounded-md border border-slate-800 text-white',
  };

  return (
    <div
      onClick={onClick}
      className={`${variants[variant]} ${
        padding ? 'p-5' : ''
      } ${
        hover ? 'hover:border-slate-400 hover:bg-slate-50/50 transition-all duration-200 cursor-pointer' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`mb-4 border-b border-slate-100 pb-2 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <h3 className={`text-base font-bold text-slate-900 tracking-tight font-display ${className}`}>{children}</h3>;
}

export function CardDescription({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-xs text-slate-500 mt-1 leading-relaxed ${className}`}>{children}</p>;
}

export function CardContent({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

export function CardFooter({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`mt-4 border-t border-slate-100 pt-3 ${className}`}>{children}</div>;
}
