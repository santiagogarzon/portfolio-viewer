"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4 px-4">
      <h1 className="text-2xl font-semibold text-slate-800">Something went wrong</h1>
      <p className="text-sm text-slate-600 text-center max-w-md">{error.message || "An unexpected error occurred."}</p>
      <button type="button" onClick={() => reset()} className="btn-primary text-sm">
        Try again
      </button>
    </div>
  );
}
