import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  className?: string;
  padding?: boolean;
  hover?: boolean;
  variant?: 'default' | 'premium' | 'glass' | 'dark' | 'bordered';
}

function CardRoot({ children, className = '', padding = true, hover = false, variant = 'default', onClick, ...props }: CardProps) {
  const variants = {
    default: 'bg-white rounded-md border border-slate-200',
    premium: 'bg-white rounded-md border border-slate-300',
    glass: 'bg-white/90 backdrop-blur-sm rounded-md border border-slate-200',
    dark: 'bg-slate-900 rounded-md border border-slate-800 text-white',
    bordered: 'bg-white rounded-md border border-slate-200',
  };

  return (
    <div
      onClick={onClick}
      className={`${variants[variant]} ${
        padding ? 'p-5' : ''
      } ${
        hover ? 'hover:border-slate-400 hover:bg-slate-50/50 transition-all duration-200 cursor-pointer' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`mb-4 border-b border-slate-100 pb-2 ${className}`} {...props}>{children}</div>;
}

export function CardTitle({ children, className = '', ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={`text-base font-bold text-slate-900 tracking-tight font-display ${className}`} {...props}>{children}</h3>;
}

export function CardDescription({ children, className = '', ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={`text-xs text-slate-500 mt-1 leading-relaxed ${className}`} {...props}>{children}</p>;
}

export function CardContent({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={className} {...props}>{children}</div>;
}

export function CardFooter({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`mt-4 border-t border-slate-100 pt-3 ${className}`} {...props}>{children}</div>;
}

export const Card = Object.assign(CardRoot, {
  Header: CardHeader,
  Title: CardTitle,
  Description: CardDescription,
  Content: CardContent,
  Footer: CardFooter,
});
