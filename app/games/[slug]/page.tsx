import type { Metadata } from "next";
import { GameClient } from "@/components/game-client";
import { GAMES, getGame } from "@/lib/catalog";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return GAMES.map((game) => ({ slug: game.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const game = getGame(slug);
  return { title: game?.name ?? "게임" };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!getGame(slug)) notFound();
  return <GameClient slug={slug} />;
}
