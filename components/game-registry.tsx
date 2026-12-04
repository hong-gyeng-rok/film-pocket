"use client";

import type { ComponentType } from "react";
import { BallzGame } from "@/games/ballz";
import { BattlerGame } from "@/games/battler";
import { BingoGame } from "@/games/bingo";
import { BlackjackGame } from "@/games/blackjack";
import { BlocksGame } from "@/games/blocks";
import { BreakoutGame } from "@/games/breakout";
import { BreweryGame } from "@/games/brewery";
import { CatchGame } from "@/games/catch";
import { CollectGame } from "@/games/collect";
import { FlappyGame } from "@/games/flappy";
import { GoStopGame } from "@/games/gostop";
import { HexGame } from "@/games/hex";
import { KnifeGame } from "@/games/knife";
import { MahjongGame } from "@/games/mahjong";
import { MergeGame } from "@/games/merge";
import { MinesGame } from "@/games/mines";
import { OneCardGame } from "@/games/onecard";
import { PokerGame } from "@/games/poker";
import { PuzzlesGame } from "@/games/puzzles";
import { QuestGame } from "@/games/quest";
import { ReactionGame } from "@/games/reaction";
import { RopeGame } from "@/games/rope";
import { RunnerGame } from "@/games/runner";
import { ScoundrelGame } from "@/games/scoundrel";
import { SevenGame } from "@/games/seven";
import { SnakeGame } from "@/games/snake";
import { StackGame } from "@/games/stack";
import { SurvivorGame } from "@/games/survivor";
import { StoryGame } from "@/games/story";
import { TwinStickGame } from "@/games/twinstick";
import { Twenty48Game } from "@/games/twenty48";
import type { GameProps } from "@/lib/types";

export const GAME_COMPONENTS: Record<string, ComponentType<GameProps>> = {
  flappy: FlappyGame,
  stack: StackGame,
  rope: RopeGame,
  "2048": Twenty48Game,
  runner: RunnerGame,
  snake: SnakeGame,
  breakout: BreakoutGame,
  ballz: BallzGame,
  catch: CatchGame,
  merge: MergeGame,
  mahjong: MahjongGame,
  blocks: BlocksGame,
  mines: MinesGame,
  hex: HexGame,
  knife: KnifeGame,
  reaction: ReactionGame,
  survivor: SurvivorGame,
  twinstick: TwinStickGame,
  quest: QuestGame,
  poker: PokerGame,
  seven: SevenGame,
  blackjack: BlackjackGame,
  gostop: GoStopGame,
  onecard: OneCardGame,
  scoundrel: ScoundrelGame,
  puzzles: PuzzlesGame,
  story: StoryGame,
  battler: BattlerGame,
  brewery: BreweryGame,
  collect: CollectGame,
  bingo: BingoGame,
};
