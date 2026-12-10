export default function DashboardLoading() {
  return <main aria-busy="true" className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
    <p role="status" className="text-sm text-zinc-400">Loading your wallet records…</p>
    <div aria-hidden="true" className="mt-6 grid animate-pulse gap-4 sm:grid-cols-2">
      {[0, 1, 2, 3].map(item => <div key={item} className="h-32 rounded-2xl border border-white/10 bg-zinc-900/40 motion-reduce:animate-none" />)}
    </div>
  </main>;
}
