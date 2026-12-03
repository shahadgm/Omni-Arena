# Omni Arena — Strategy Games Specification (PATHLOCK & CROWNLOCK)

This specification defines the exact rules, board geometry, edge cases, turn management, timer model, and server-authoritative multiplayer/tournament architecture for **PATHLOCK** and **CROWNLOCK**.

---

## 1. Core Barricade & Grid Mechanics

### 1.1 Coordinate System
- Cells are indexed `(r, c)` with `0 <= r < size` and `0 <= c < size`:
  - `r = 0` is the **North (Top)** edge; `r = size - 1` is the **South (Bottom)** edge.
  - `c = 0` is the **West (Left)** edge; `c = size - 1` is the **East (Right)** edge.
- Every barricade has anchor `(row, col)` (`0 <= row <= size - 2`, `0 <= col <= size - 2`) and orientation `dir` (`'H'` or `'V'`):
  - **Horizontal (`'H'`)** at `(row, col)` spans two unit segments across the boundary between rows `row` and `row + 1`:
    - Blocks `(row, col) <-> (row + 1, col)`
    - Blocks `(row, col + 1) <-> (row + 1, col + 1)`
  - **Vertical (`'V'`)** at `(row, col)` spans two unit segments across the boundary between columns `col` and `col + 1`:
    - Blocks `(row, col) <-> (row, col + 1)`
    - Blocks `(row + 1, col) <-> (row + 1, col + 1)`

### 1.2 Barricade Overlap & Intersection Rules
A candidate barricade `(row, col, dir)` is rejected if:
1. Out of anchor bounds (`row < 0 || row > size - 2 || col < 0 || col > size - 2`).
2. Identical barricade already exists at `(row, col, dir)`.
3. Parallel segment overlap:
   - `'H'` at `(row, col)` conflicts with existing `'H'` at `(row, col - 1)` or `(row, col + 1)`.
   - `'V'` at `(row, col)` conflicts with existing `'V'` at `(row - 1, col)` or `(row + 1, col)`.
4. Perpendicular midpoint crossing:
   - `'H'` at `(row, col)` conflicts with existing `'V'` at `(row, col)` (and vice versa).
   - Non-crossing perpendicular L/T-junctions at endpoints are permitted.

### 1.3 Movement & Jumping Rules
From current cell `(r, c)`, evaluate each orthogonal direction `(dr, dc) in {(-1,0), (1,0), (0,-1), (0,1)}`:
1. Let adjacent cell `N = (r + dr, c + dc)`.
2. If `N` is out of bounds or the unit edge `(r, c) <-> N` is blocked by a barricade, no move is possible in this direction.
3. **Simple step**: If `N` is not occupied by any active player's pawn, `(N.r, N.c)` is a legal move.
4. **Opponent present at `N`**:
   - Compute straight jump cell `J = (N.r + dr, N.c + dc)`.
   - **Straight jump**: If `J` is within bounds, the unit edge `N <-> J` is **not** blocked by a barricade, and `J` is **not** occupied by another active pawn, then `J` is the only jump allowed along direction `(dr, dc)` (diagonal sidesteps are **disallowed** while straight jump is open).
   - **Diagonal sidestep**: Otherwise (when `J` is out of bounds, blocked behind `N` by a barricade, **or occupied by a third pawn** in 4-player play):
     - Evaluate the two cells orthogonal to `(dr, dc)` from `N`: `D1 = (N.r + dc, N.c + dr)` and `D2 = (N.r - dc, N.c - dr)`.
     - Each `Di` that is within bounds, unblocked along `N <-> Di`, and **unoccupied** is a legal diagonal jump.
   - Multi-pawn triple jumps are **not** permitted: a pawn never leaps two consecutive occupied squares in one turn.

### 1.4 Route Preservation (BFS Guarantee)
- Every legal barricade placement must preserve at least one valid, barricade-free orthogonal path along the grid from **every active (non-eliminated) player's current cell** to **that player's destination**.
- Pathfinding BFS checks cell adjacency across unblocked unit edges only (other pawns do not make a corridor permanently impassable because pawns move on their turns).

---

## 2. PATHLOCK (2-Player Edition)

- **Board size**: `9 × 9` (`r, c in 0..8`).
- **Players & Starting Positions**:
  - **Player 0 (Indigo)**: Starts at `(8, 4)` (South center). **Destination**: Any square on row `0`.
  - **Player 1 (Rose)**: Starts at `(0, 4)` (North center). **Destination**: Any square on row `8`.
- **Barricades**: `10` barricades per player.
- **Turn Rotation**: Strictly alternating `0 -> 1 -> 0 -> 1 ...`.
- **Win Conditions**:
  1. **Destination reached**: Active player moves onto their target edge (`r === 0` for P0, `r === 8` for P1).
  2. **Resignation / Timeout**: If a player resigns or exhausts their timer / disconnect grace window, the opponent wins immediately (`winReason: 'resignation' | 'timeout'`).

---

## 3. CROWNLOCK (4-Player Edition)

- **Board size**: `11 × 11` (`r, c in 0..10`).
- **Central Crown**: Square `(5, 5)` at the exact intersection of all axes.
- **Players & Starting Edge Centers**:
  - **Player 0 (`red` / Crimson)**: North edge center `(0, 5)`.
  - **Player 1 (`blue` / Cobalt)**: East edge center `(5, 10)`.
  - **Player 2 (`yellow` / Amber)**: South edge center `(10, 5)`.
  - **Player 3 (`green` / Emerald)**: West edge center `(5, 0)`.
- **Barricades**: `10` barricades per player (`40` total across the table).
- **Goal**: First player whose pawn enters `(5, 5)` (via orthogonal step, straight jump, or legal diagonal sidestep) claims the Crown and wins immediately.
- **4-Player Edge Cases**:
  1. **Turn rotation with eliminations**: Turn advances `(currentTurn + k) % 4` to the first player with `eliminated === false`.
  2. **Route preservation for all active players**: Tentatively placing a barricade runs BFS from **all remaining non-eliminated players** (`!p.eliminated`) to `(5, 5)`. Eliminating even one active player's final path to the Crown rejects the barricade.
  3. **Diagonal jumping past a 2-pawn line**: When straight jump `J` is occupied by a third pawn, `J` cannot be landed on and triggers legal unblocked diagonal sidesteps around `N`.
  4. **Resignations & Disconnected Players**:
     - Each player holds an individual active timer bank (`playerRemainingMs[0..3]`). On each server-validated turn, elapsed time since `turnStartedAtMs` is deducted strictly from `playerRemainingMs[currentTurn]`.
     - If a player **resigns**, **runs out of time (`<= 0ms`)**, or **disconnects beyond grace threshold**, that player is marked `eliminated: true` and their pawn is cleared from the board (`pos: null`) so eliminated pawns never permanently block narrow 1-cell corridors to the Crown. Already-placed barricades remain in play.
     - If elimination reduces remaining active players to `1`, that last active player wins immediately (`winReason: 'last_player_standing'`).
  5. **Scoring & Integration (Leaderboards / History / Tournaments)**:
     - Winners receive authoritative match points incorporating victory bonus, opponent tier/survival count, barricade efficiency, and speed (`score` & `displayScore`), saved to `results` and `leaderboardEntries` via `/api/rpc` so Tournament Standings and Student History remain Spark-compatible and tamper-proof.
