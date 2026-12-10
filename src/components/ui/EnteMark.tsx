import Image from "next/image";

/** Original artwork, with its outer padding cropped only for display. */
export default function EnteMark({ size = 32 }: { size?: number }) {
  return <span className="relative inline-block shrink-0 overflow-hidden rounded-[26%]" style={{ width: size, height: size }} aria-hidden="true">
    <Image src="/ente-bank-logo.png" alt="" width={128} height={128} className="h-full w-full scale-[1.75] object-cover" />
  </span>;
}
