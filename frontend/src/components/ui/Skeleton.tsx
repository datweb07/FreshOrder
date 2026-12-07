export function ProductCardSkeleton() {
  return (
    <div
      className="animate-pulse overflow-hidden rounded-2xl border border-line bg-white p-4"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] w-full rounded-xl bg-gray-100" />
      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="h-5 w-20 rounded-full bg-gray-100" />
        <div className="h-4 w-16 rounded-full bg-gray-100" />
      </div>
      <div className="mt-3 h-5 w-3/4 rounded bg-gray-100" />
      <div className="mt-2 h-4 w-1/2 rounded bg-gray-100" />
      <div className="mt-4 flex items-center justify-between">
        <div className="h-6 w-28 rounded bg-gray-100" />
        <div className="h-10 w-24 rounded-full bg-gray-100" />
      </div>
    </div>
  );
}

export function OrderRowSkeleton() {
  return (
    <div
      className="animate-pulse rounded-2xl border border-line bg-white p-5"
      aria-hidden="true"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-5 w-32 rounded bg-gray-100" />
        <div className="h-6 w-28 rounded-full bg-gray-100" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="h-4 w-24 rounded bg-gray-100" />
        <div className="h-4 w-24 rounded bg-gray-100" />
        <div className="h-4 w-24 rounded bg-gray-100" />
        <div className="h-4 w-24 rounded bg-gray-100" />
      </div>
    </div>
  );
}
