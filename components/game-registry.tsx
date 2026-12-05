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
import { D20DungeonGame } from "@/games/d20-dungeon";
import { FlappyGame } from "@/games/flappy";
import { GoStopGame } from "@/games/gostop";
import { MahjongGame } from "@/games/mahjong";
import { MergeGame } from "@/games/merge";
import { MinesGame } from "@/games/mines";
import { NonogramGame } from "@/games/nonogram";
import { PokerGame } from "@/games/poker";
import { QuestGame } from "@/games/quest";
import { RunnerGame } from "@/games/runner";
import { ScoundrelGame } from "@/games/scoundrel";
import { SnakeGame } from "@/games/snake";
import { StackGame } from "@/games/stack";
import { StoryGame } from "@/games/story";
import { SudokuGame } from "@/games/sudoku";
import { SurvivorGame } from "@/games/survivor";
import { TwinStickGame } from "@/games/twinstick";
import { Twenty48Game } from "@/games/twenty48";
import { WordGame } from "@/games/word";
import type { GameProps } from "@/lib/types";

export const GAME_COMPONENTS: Record<string, ComponentType<GameProps>> = {
  flappy: FlappyGame,
  stack: StackGame,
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
  survivor: SurvivorGame,
  twinstick: TwinStickGame,
  quest: QuestGame,
  poker: PokerGame,
  blackjack: BlackjackGame,
  gostop: GoStopGame,
  scoundrel: ScoundrelGame,
  word: WordGame,
  sudoku: SudokuGame,
  nonogram: NonogramGame,
  story: StoryGame,
  "d20-dungeon": D20DungeonGame,
  battler: BattlerGame,
  brewery: BreweryGame,
  collect: CollectGame,
  bingo: BingoGame,
};
