'use client';

import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { getFullImageUrl } from '@/lib/utils';

export function ProductImage({
  src,
  fallbackSrc,
  alt,
  className = '',
}: {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const imageSrc = getFullImageUrl(usingFallback ? fallbackSrc : src);

  useEffect(() => {
    setFailed(false);
    setUsingFallback(false);
  }, [src, fallbackSrc]);

  if (!imageSrc || failed) {
    return (
      <div className={`flex items-center justify-center bg-slate-50 text-slate-300 ${className}`} role="img" aria-label={alt}>
        <Package className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={imageSrc}
      alt={alt}
      className={className}
      onError={() => {
        if (!usingFallback && fallbackSrc) setUsingFallback(true);
        else setFailed(true);
      }}
    />
  );
}
