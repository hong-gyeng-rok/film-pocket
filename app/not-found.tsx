import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="brand-kicker justify-center">빈 프레임</p>
        <h1 className="mt-3 text-3xl font-black">이 컷은 없어요</h1>
        <p className="mt-2 text-dim">롤을 되감아 홈으로 돌아가 주세요.</p>
        <Link href="/" className="film-btn mt-6 inline-grid place-items-center">
          홈으로
        </Link>
      </div>
    </main>
  );
}
