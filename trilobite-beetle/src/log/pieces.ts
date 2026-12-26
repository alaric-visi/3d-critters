/** The log is cut into pieces that pass under the beetle and come round again. Things growing on a piece ride with it. */
import * as THREE from 'three';
import { scene } from '../scene';
import { mod } from '../utils';
import { PERIOD } from './sites';

const PIECES = 8;
export const PIECE_LENGTH = PERIOD / PIECES;

export interface Piece {
  /** Everything on it is placed relative to `start`. */
  group: THREE.Group;
  /** Distance along the log. */
  start: number;
}
export const pieces: readonly Piece[] = Array.from({ length: PIECES }, (_, i) => {
  const group = new THREE.Group();
  scene.add(group);
  return { group, start: i * PIECE_LENGTH };
});
export const pieceAt = (s: number) => pieces[Math.floor(mod(s, PERIOD) / PIECE_LENGTH)];

type Watcher = (piece: Piece, distance: number) => void;
const watchers: Watcher[] = [];
/** Calls back every frame with each piece's distance from the beetle, so that far ones can be drawn simply. */
export const onPieceMoved = (watcher: Watcher) => watchers.push(watcher);

export function movePieces(scroll: number) {
  for (const piece of pieces) {
    const middle = piece.start + PIECE_LENGTH / 2 - scroll;
    const near = middle - PERIOD * Math.round(middle / PERIOD);
    piece.group.position.z = near - PIECE_LENGTH / 2;
    for (const watch of watchers) watch(piece, Math.max(0, Math.abs(near) - PIECE_LENGTH / 2));
  }
}
