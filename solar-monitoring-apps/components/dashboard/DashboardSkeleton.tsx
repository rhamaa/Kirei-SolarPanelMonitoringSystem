const BLOCKS = [
  "h-[480px] lg:col-span-5",
  "h-[480px] lg:col-span-7",
  "h-80 lg:col-span-4",
  "h-80 lg:col-span-4",
  "h-80 lg:col-span-4",
];

export function DashboardSkeleton() {
  return (
    <main className="mx-auto max-w-[1480px] p-3 sm:p-5" aria-busy="true">
      <p role="status" className="sr-only">
        Loading readings
      </p>
      <div className="rounded-3xl bg-shell p-4 sm:p-6">
        <div className="h-11 w-48 animate-pulse rounded-full bg-track motion-reduce:animate-none" />
        <div className="mt-5 grid gap-4 lg:grid-cols-12">
          {BLOCKS.map((size, i) => (
            <div key={i} className={`animate-pulse rounded-2xl bg-track motion-reduce:animate-none ${size}`} />
          ))}
        </div>
      </div>
    </main>
  );
}
