import { LoadingIndicator } from '@/components/ui/loading-indicator';

export default function RootLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <LoadingIndicator label="Loading IndNetGlobal" />
    </div>
  );
}
