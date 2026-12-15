import Image from "next/image";

/** Logo Griyamatiq. Versi gelap memakai tulisan hijau muda agar tetap terbaca di latar gelap. */
export function Logo({ className = "h-7" }: { className?: string }) {
  return (
    <>
      <Image
        src="/brand/griyamatiq.png"
        alt="Griyamatiq"
        width={699}
        height={160}
        priority
        className={`w-auto dark:hidden ${className}`}
      />
      <Image
        src="/brand/griyamatiq-dark.png"
        alt="Griyamatiq"
        width={699}
        height={160}
        priority
        className={`hidden w-auto dark:block ${className}`}
      />
    </>
  );
}
