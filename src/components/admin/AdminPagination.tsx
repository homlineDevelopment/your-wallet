import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

export default function AdminPagination({ page, hasNext, href }: { page: number; hasNext: boolean; href: string }) {
  return <nav aria-label="Pagination" className="mt-5 flex items-center justify-between gap-3 text-xs">
    {page > 1 ? <Link className="btn-secondary text-xs" href={`${href}&page=${page - 1}`} scroll={false}><ArrowLeft size={13} />Previous</Link> : <span className="text-zinc-600">First page</span>}
    <span className="text-zinc-500">Page {page}</span>
    {hasNext ? <Link className="btn-secondary text-xs" href={`${href}&page=${page + 1}`} scroll={false}>Next<ArrowRight size={13} /></Link> : <span className="text-zinc-600">End of results</span>}
  </nav>;
}
