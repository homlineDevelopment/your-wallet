export default function AdminLoading() {
  return <main aria-busy="true" className="mx-auto max-w-7xl px-4 py-16 sm:px-6"><p role="status" className="text-sm text-zinc-400">Loading administration…</p><div aria-hidden="true" className="mt-7 grid gap-4 motion-safe:animate-pulse sm:grid-cols-3">{[0, 1, 2].map(value => <div key={value} className="h-32 rounded-2xl border border-white/10 bg-zinc-900/40" />)}</div></main>;
}
