'use client';

import React from 'react';

interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string;
  alt?: string;
  initials?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  status?: 'online' | 'away' | 'offline';
  className?: string;
  children?: React.ReactNode;
}

const sizeMap: Record<string, string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
};

const statusSize: Record<string, string> = {
  sm: 'w-2 h-2 right-0 bottom-0',
  md: 'w-2.5 h-2.5 right-0 bottom-0',
  lg: 'w-3 h-3 right-0 bottom-0',
  xl: 'w-3.5 h-3.5 right-0.5 bottom-0.5',
};

const statusColor: Record<string, string> = {
  online: 'bg-success-500',
  away: 'bg-warning-500',
  offline: 'bg-text-light',
};

export function Avatar({ src, alt = '', initials, size = 'md', status, className = '', children, ...props }: AvatarProps) {
  return (
    <div className={`relative inline-flex shrink-0 rounded-full overflow-hidden ${sizeMap[size]} ${className}`} {...props}>
      {children ? (
        children
      ) : src ? (
        <img
          src={src}
          alt={alt}
          className="w-full h-full object-cover bg-surface-muted rounded-full"
        />
      ) : (
        <div className="w-full h-full bg-gradient-brand flex items-center justify-center text-white font-semibold rounded-full">
          {initials || '?'}
        </div>
      )}
      {status && (
        <span
          className={`absolute ${statusSize[size]} ${statusColor[status]} ring-2 ring-white rounded-full`}
        />
      )}
    </div>
  );
}

export function AvatarImage({ src, alt = '', className = '', ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
  if (!src) return null;
  return <img src={src} alt={alt} className={`w-full h-full object-cover bg-surface-muted rounded-full ${className}`} {...props} />;
}

export function AvatarFallback({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`w-full h-full bg-gradient-brand flex items-center justify-center text-white font-semibold rounded-full ${className}`} {...props}>
      {children}
    </div>
  );
}
