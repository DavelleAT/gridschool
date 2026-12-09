export type Board = number[];
export type Notes = number[];
export type CellDigit = [cell: number, digit: number];
export type NoteDelta = [cell: number, mask: number];
export interface Move {
  t: Technique;
  key: number[];
  reason?: string;
  put: CellDigit | null;
  cut: CellDigit[];
  evidence?: number[];
  scope?: number[];
  u?: number;
}
export interface Puzzle {
  b: string;
  d?: NoteDelta[];
  u?: number;
  n?: number;
  i?: number;
  j?: CellDigit[];
  a?: Technique;
  x?: number;
}
export type PoolKind = 'ex' | 'drill' | 'none' | 'apply' | 'watch';
export type SpotLevel = 1 | 2 | 3;
export interface PuzzlePools extends Partial<Record<PoolKind, Puzzle[]>> {
  spot?: Partial<Record<SpotLevel, [source: string, squares: string][]>>;
}
export type Catalog = Record<number, PuzzlePools>;
export type Stage = 'learn' | 'drill' | 'apply' | 'spot' | 'done';
import type { Technique } from './curriculum';
