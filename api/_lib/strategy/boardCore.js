/**
 * Shared board geometry, barricade collision, orthogonal/jump movement,
 * and shortest-path BFS engine for PATHLOCK (9x9) and CROWNLOCK (11x11).
 * Pure ESM with zero platform-specific dependencies.
 */

export const ORTHO_DIRS = [
  { dr: -1, dc: 0 }, // North
  { dr: 1, dc: 0 },  // South
  { dr: 0, dc: -1 }, // West
  { dr: 0, dc: 1 }   // East
];

export function isWithinBoard(r, c, boardSize) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < boardSize && c >= 0 && c < boardSize;
}

/**
 * Returns true if stepping orthogonally between adjacent squares (r1, c1) and (r2, c2)
 * crosses any 2-segment barricade.
 */
export function isEdgeBlocked(r1, c1, r2, c2, barricades) {
  if (!Array.isArray(barricades) || barricades.length === 0) return false;
  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return true;

  if (c1 === c2) {
    // Moving North or South across horizontal wall row boundary minR | minR+1
    const minR = Math.min(r1, r2);
    for (let i = 0; i < barricades.length; i++) {
      const w = barricades[i];
      if (w.dir === 'H' && w.row === minR && (w.col === c1 || w.col === c1 - 1)) {
        return true;
      }
    }
    return false;
  }

  // Moving West or East across vertical wall col boundary minC | minC+1
  const minC = Math.min(c1, c2);
  for (let i = 0; i < barricades.length; i++) {
    const w = barricades[i];
    if (w.dir === 'V' && w.col === minC && (w.row === r1 || w.row === r1 - 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Checks bounds and geometric overlap/midpoint intersection against existing barricades.
 */
export function conflictsWithBarricade(candidate, existingBarricades, boardSize) {
  if (!candidate || typeof candidate !== 'object') return true;
  const { row, col, dir } = candidate;
  if (dir !== 'H' && dir !== 'V') return true;
  if (!Number.isInteger(row) || !Number.isInteger(col)) return true;
  if (row < 0 || row > boardSize - 2 || col < 0 || col > boardSize - 2) return true;

  for (let i = 0; i < existingBarricades.length; i++) {
    const w = existingBarricades[i];
    if (w.row === row && w.col === col && w.dir === dir) return true;
    // Perpendicular midpoint crossing
    if (w.row === row && w.col === col && w.dir !== dir) return true;
    // Parallel 1-segment overlap
    if (dir === 'H' && w.dir === 'H' && w.row === row && Math.abs(w.col - col) === 1) return true;
    if (dir === 'V' && w.dir === 'V' && w.col === col && Math.abs(w.row - row) === 1) return true;
  }
  return false;
}

/**
 * BFS shortest path from startPos to any cell satisfying isGoalFn(pos).
 * Returns { distance, path } or null if completely cut off.
 */
export function findShortestPath(startPos, isGoalFn, boardSize, barricades) {
  if (!startPos || !isWithinBoard(startPos.r, startPos.c, boardSize)) return null;
  if (isGoalFn(startPos)) return { distance: 0, path: [{ r: startPos.r, c: startPos.c }] };

  const total = boardSize * boardSize;
  const visited = new Uint8Array(total);
  const parent = new Int16Array(total).fill(-1);
  const queue = new Int16Array(total);
  let head = 0;
  let tail = 0;

  const startIdx = startPos.r * boardSize + startPos.c;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  while (head < tail) {
    const cur = queue[head++];
    const r = Math.floor(cur / boardSize);
    const c = cur % boardSize;

    for (let d = 0; d < 4; d++) {
      const nr = r + ORTHO_DIRS[d].dr;
      const nc = c + ORTHO_DIRS[d].dc;
      if (!isWithinBoard(nr, nc, boardSize)) continue;
      const nextIdx = nr * boardSize + nc;
      if (visited[nextIdx]) continue;
      if (isEdgeBlocked(r, c, nr, nc, barricades)) continue;

      visited[nextIdx] = 1;
      parent[nextIdx] = cur;

      const cell = { r: nr, c: nc };
      if (isGoalFn(cell)) {
        const path = [];
        let trace = nextIdx;
        while (trace !== -1) {
          path.push({ r: Math.floor(trace / boardSize), c: trace % boardSize });
          trace = parent[trace];
        }
        path.reverse();
        return { distance: path.length - 1, path };
      }

      queue[tail++] = nextIdx;
    }
  }

  return null;
}

export function hasPathToGoal(startPos, isGoalFn, boardSize, barricades) {
  return findShortestPath(startPos, isGoalFn, boardSize, barricades) !== null;
}

/**
 * Computes all legal pawn move destinations for playerIndex given active pawns & barricades.
 * Eliminated players have pos === null and are ignored as obstacles.
 */
export function getLegalPawnMovesForPlayer(players, playerIndex, boardSize, barricades) {
  const mover = players[playerIndex];
  if (!mover || mover.eliminated || !mover.pos) return [];

  const { r, c } = mover.pos;
  const occupied = new Set();
  for (let i = 0; i < players.length; i++) {
    if (i === playerIndex) continue;
    const p = players[i];
    if (!p.eliminated && p.pos) {
      occupied.add(`${p.pos.r},${p.pos.c}`);
    }
  }

  const legal = [];
  const seen = new Set();
  const pushMove = (mr, mc) => {
    const key = `${mr},${mc}`;
    if (!seen.has(key)) {
      seen.add(key);
      legal.push({ r: mr, c: mc });
    }
  };

  for (let d = 0; d < 4; d++) {
    const { dr, dc } = ORTHO_DIRS[d];
    const nr = r + dr;
    const nc = c + dc;
    if (!isWithinBoard(nr, nc, boardSize)) continue;
    if (isEdgeBlocked(r, c, nr, nc, barricades)) continue;

    if (!occupied.has(`${nr},${nc}`)) {
      pushMove(nr, nc);
      continue;
    }

    // Orthogonal neighbor is occupied: evaluate straight jump first
    const jr = nr + dr;
    const jc = nc + dc;
    const canStraightJump =
      isWithinBoard(jr, jc, boardSize) &&
      !isEdgeBlocked(nr, nc, jr, jc, barricades) &&
      !occupied.has(`${jr},${jc}`);

    if (canStraightJump) {
      pushMove(jr, jc);
    } else {
      // Blocked by edge, barricade behind opponent, or 3rd pawn -> diagonal sidesteps
      const side1R = nr + dc;
      const side1C = nc + dr;
      if (
        isWithinBoard(side1R, side1C, boardSize) &&
        !isEdgeBlocked(nr, nc, side1R, side1C, barricades) &&
        !occupied.has(`${side1R},${side1C}`)
      ) {
        pushMove(side1R, side1C);
      }

      const side2R = nr - dc;
      const side2C = nc - dr;
      if (
        isWithinBoard(side2R, side2C, boardSize) &&
        !isEdgeBlocked(nr, nc, side2R, side2C, barricades) &&
        !occupied.has(`${side2R},${side2C}`)
      ) {
        pushMove(side2R, side2C);
      }
    }
  }

  return legal;
}

/**
 * Shared route-preservation validator for a candidate barricade across all active players.
 */
export function isBarricadePreservingAllPaths(players, boardSize, barricades, candidate, isGoalForPlayer) {
  if (conflictsWithBarricade(candidate, barricades, boardSize)) return false;
  const nextBarricades = [...barricades, { row: candidate.row, col: candidate.col, dir: candidate.dir }];

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p || p.eliminated || !p.pos) continue;
    const ok = hasPathToGoal(p.pos, (pos) => isGoalForPlayer(i, pos), boardSize, nextBarricades);
    if (!ok) return false;
  }

  return true;
}

export function getAllLegalBarricades(players, playerIndex, boardSize, barricades, isGoalForPlayer) {
  const player = players[playerIndex];
  if (!player || player.eliminated || (player.barricadesRemaining ?? 0) <= 0) return [];

  const valid = [];
  for (let row = 0; row <= boardSize - 2; row++) {
    for (let col = 0; col <= boardSize - 2; col++) {
      for (const dir of ['H', 'V']) {
        const cand = { row, col, dir };
        if (isBarricadePreservingAllPaths(players, boardSize, barricades, cand, isGoalForPlayer)) {
          valid.push(cand);
        }
      }
    }
  }
  return valid;
}
