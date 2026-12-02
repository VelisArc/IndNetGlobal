import Link from 'next/link';
import { FileQuestion } from '@/components/icons/lucide-fallback';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 bg-surface-muted rounded-2xl flex items-center justify-center mx-auto mb-4">
          <FileQuestion className="w-8 h-8 text-text-light" />
        </div>
        <h2 className="text-xl font-bold text-text mb-2">Page not found</h2>
        <p className="text-sm text-text-muted mb-6">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div className="flex gap-3 justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center px-5 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-semibold hover:bg-primary-700 transition-colors"
          >
            Go Home
          </Link>
          <Link
            href="/search"
            className="inline-flex items-center justify-center px-5 py-2.5 border border-border text-text rounded-lg text-sm font-semibold hover:bg-surface-hover transition-colors"
          >
            Browse Products
          </Link>
        </div>
      </div>
    </div>
  );
}
