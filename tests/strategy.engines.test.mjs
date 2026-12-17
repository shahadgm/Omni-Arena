import assert from 'node:assert/strict';
import {
  PATHLOCK_CONFIG,
  createPathlockState,
  getLegalPathlockMoves,
  isLegalPathlockBarricade,
  applyPathlockAction,
  resignPathlockPlayer,
  applyPathlockTimeout
} from '../api/_lib/strategy/pathlockEngine.js';
import {
  CROWNLOCK_CONFIG,
  createCrownlockState,
  getLegalCrownlockMoves,
  isLegalCrownlockBarricade,
  applyCrownlockAction,
  eliminateCrownlockPlayer
} from '../api/_lib/strategy/crownlockEngine.js';
import { chooseStrategyBotAction } from '../api/_lib/strategy/strategyBot.js';
import { scoreStrategySubmission } from '../api/_lib/scoreValidators.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// =========================================================================
// 1. PATHLOCK ENGINE TESTS (2-Player, 9x9, 10 Barricades)
// =========================================================================
test('PATHLOCK initializes 9x9 board, opposite starts (8,4)/(0,4), 10 barricades each', () => {
  const s = createPathlockState({ turnTimeMs: 120000, nowMs: 1000 });
  assert.equal(s.boardSize, 9);
  assert.equal(PATHLOCK_CONFIG.playerCount, 2);
  assert.deepEqual(s.players[0].pos, { r: 8, c: 4 });
  assert.deepEqual(s.players[1].pos, { r: 0, c: 4 });
  assert.equal(s.players[0].barricadesRemaining, 10);
  assert.equal(s.players[1].barricadesRemaining, 10);
  assert.equal(s.currentTurn, 0);
});

test('PATHLOCK straight jump over opponent & diagonal jump when blocked behind opponent', () => {
  let s = createPathlockState({ nowMs: 1000 });
  // Place pawns adjacent at (4,4) and (3,4)
  s.players[0].pos = { r: 4, c: 4 };
  s.players[1].pos = { r: 3, c: 4 };

  // Straight jump North to (2,4) must be legal; diagonal sidesteps must NOT be allowed
  const straightMoves = getLegalPathlockMoves(s, 0);
  assert.ok(straightMoves.some((m) => m.r === 2 && m.c === 4), 'Expected straight jump (2,4)');
  assert.ok(!straightMoves.some((m) => m.r === 3 && (m.c === 3 || m.c === 5)), 'Diagonal sidestep must be disallowed when straight jump is open');

  // Add horizontal barricade directly behind P1 between row 2 and 3 at anchor (2,4)
  s.barricades.push({ row: 2, col: 4, dir: 'H' });
  const diagMoves = getLegalPathlockMoves(s, 0);
  assert.ok(!diagMoves.some((m) => m.r === 2 && m.c === 4), 'Blocked straight jump must not appear');
  assert.ok(diagMoves.some((m) => m.r === 3 && m.c === 3), 'Diagonal West sidestep (3,3) should open');
  assert.ok(diagMoves.some((m) => m.r === 3 && m.c === 5), 'Diagonal East sidestep (3,5) should open');
});

test('PATHLOCK diagonal sidestep blocked if side wall blocks between opponent and diagonal square', () => {
  const s = createPathlockState({ nowMs: 1000 });
  s.players[0].pos = { r: 4, c: 4 };
  s.players[1].pos = { r: 3, c: 4 };
  s.barricades.push({ row: 2, col: 4, dir: 'H' }); // Blocks straight jump
  s.barricades.push({ row: 2, col: 3, dir: 'V' }); // Blocks (3,4)<->(3,3)
  const moves = getLegalPathlockMoves(s, 0);
  assert.ok(!moves.some((m) => m.r === 3 && m.c === 3), 'Wall-blocked diagonal (3,3) must be excluded');
  assert.ok(moves.some((m) => m.r === 3 && m.c === 5), 'Unblocked diagonal (3,5) remains legal');
});

test('PATHLOCK rejects overlapping, midpoint-crossing, out-of-bounds, and path-blocking barricades', () => {
  let s = createPathlockState({ nowMs: 1000 });
  // Out of bounds
  assert.equal(isLegalPathlockBarricade(s, { row: 8, col: 0, dir: 'H' }), false);
  assert.equal(isLegalPathlockBarricade(s, { row: -1, col: 0, dir: 'H' }), false);

  s = applyPathlockAction(s, 0, { type: 'barricade', row: 4, col: 3, dir: 'H' }, 2000);
  assert.equal(s.currentTurn, 1);
  assert.equal(s.players[0].barricadesRemaining, 9);

  // Exact overlap, shift-by-1 parallel overlap, midpoint crossing
  assert.equal(isLegalPathlockBarricade(s, { row: 4, col: 3, dir: 'H' }), false);
  assert.equal(isLegalPathlockBarricade(s, { row: 4, col: 4, dir: 'H' }), false);
  assert.equal(isLegalPathlockBarricade(s, { row: 4, col: 3, dir: 'V' }), false);
  // T-junction at endpoint is legal
  assert.equal(isLegalPathlockBarricade(s, { row: 4, col: 2, dir: 'V' }), true);

  // Completely box in P1 at (0,0): vertical (0,0,'V') + horizontal (1,0,'H') traps (0,0) & (0,1) wait: box (0,0) with (0,0,'V') and edge?
  const trapState = createPathlockState({ nowMs: 1000 });
  trapState.players[1].pos = { r: 0, c: 0 };
  trapState.barricades = [{ row: 0, col: 0, dir: 'V' }]; // blocks c=0<->1 on rows 0,1
  // Trying to seal rows 0..1 downward from (0,0) and (1,0): wait H at (0,0) leaves (1,0) unreachable anyway; H at (1,0) leaves (0,0)->(1,0) then V(0,0) & H(1,0) locks box!
  assert.equal(isLegalPathlockBarricade(trapState, { row: 1, col: 0, dir: 'H' }), false, 'Must reject sealing P1 inside 2x1 dead-end box');
});

test('PATHLOCK detects victory upon reaching opposite goal row (including diagonal jump past edge defender) & rejects out-of-turn / post-win moves', () => {
  let s = createPathlockState({ nowMs: 1000 });
  assert.throws(() => applyPathlockAction(s, 1, { type: 'move', r: 1, c: 4 }, 2000), /turn/i);

  // P1 sits at (0, 4) blocking straight step; P0 at (1, 4) cannot land ON (0, 4) -> must diagonal jump to (0, 3) or (0, 5) to win
  s.players[0].pos = { r: 1, c: 4 };
  assert.throws(() => applyPathlockAction(s, 0, { type: 'move', r: 0, c: 4 }, 2500), /Illegal PATHLOCK move/);
  s = applyPathlockAction(s, 0, { type: 'move', r: 0, c: 5 }, 3000);
  assert.equal(s.status, 'finished');
  assert.equal(s.winnerIndex, 0);
  assert.equal(s.winReason, 'reached_destination');
  assert.throws(() => applyPathlockAction(s, 1, { type: 'move', r: 1, c: 4 }, 4000), /ended/i);
});

test('PATHLOCK resignation and timeout award opponent victory', () => {
  const s1 = resignPathlockPlayer(createPathlockState({ nowMs: 1000 }), 0, 2000);
  assert.equal(s1.status, 'finished');
  assert.equal(s1.winnerIndex, 1);
  assert.equal(s1.winReason, 'resignation');

  const s2 = applyPathlockTimeout(createPathlockState({ nowMs: 1000 }), 200000, 'timeout');
  assert.equal(s2.status, 'finished');
  assert.equal(s2.winnerIndex, 1);
  assert.equal(s2.players[0].remainingMs, 0);
});

// =========================================================================
// 2. CROWNLOCK ENGINE TESTS (4-Player, 11x11, Central Crown (5,5))
// =========================================================================
test('CROWNLOCK initializes 11x11 board, 4 edge centers, central Crown (5,5), 10 barricades each', () => {
  const s = createCrownlockState({ turnTimeMs: 180000, nowMs: 1000 });
  assert.equal(s.boardSize, 11);
  assert.equal(CROWNLOCK_CONFIG.playerCount, 4);
  assert.deepEqual(s.crownPos, { r: 5, c: 5 });
  assert.deepEqual(s.players[0].pos, { r: 0, c: 5 });
  assert.deepEqual(s.players[1].pos, { r: 5, c: 10 });
  assert.deepEqual(s.players[2].pos, { r: 10, c: 5 });
  assert.deepEqual(s.players[3].pos, { r: 5, c: 0 });
  s.players.forEach((p) => assert.equal(p.barricadesRemaining, 10));
});

test('CROWNLOCK 4-player turn rotation & central Crown win', () => {
  let s = createCrownlockState({ nowMs: 1000 });
  s = applyCrownlockAction(s, 0, { type: 'move', r: 1, c: 5 }, 2000);
  assert.equal(s.currentTurn, 1);
  s = applyCrownlockAction(s, 1, { type: 'move', r: 5, c: 9 }, 3000);
  assert.equal(s.currentTurn, 2);
  s = applyCrownlockAction(s, 2, { type: 'move', r: 9, c: 5 }, 4000);
  assert.equal(s.currentTurn, 3);
  s = applyCrownlockAction(s, 3, { type: 'move', r: 5, c: 1 }, 5000);
  assert.equal(s.currentTurn, 0);

  // Move Yellow near Crown and win by entering (5,5)
  s.players[2].pos = { r: 6, c: 5 };
  s.currentTurn = 2;
  s = applyCrownlockAction(s, 2, { type: 'move', r: 5, c: 5 }, 6000);
  assert.equal(s.status, 'finished');
  assert.equal(s.winnerIndex, 2);
  assert.equal(s.winReason, 'reached_crown');
});

test('CROWNLOCK handles 3-pawn straight-jump obstruction via diagonal sidestep onto Crown', () => {
  const s = createCrownlockState({ nowMs: 1000 });
  // Red at (4,4), Blue at (4,5), Yellow at (4,6) -> Blue blocks East of Red, Yellow blocks straight jump East!
  // So Red must be able to diagonal sidestep Southeast directly onto Crown (5,5)!
  s.players[0].pos = { r: 4, c: 4 };
  s.players[1].pos = { r: 4, c: 5 };
  s.players[2].pos = { r: 4, c: 6 };
  s.players[3].pos = { r: 5, c: 0 };

  const redMoves = getLegalCrownlockMoves(s, 0);
  assert.ok(!redMoves.some((m) => m.r === 4 && m.c === 6), 'Cannot double-jump onto occupied third pawn');
  assert.ok(redMoves.some((m) => m.r === 5 && m.c === 5), 'Diagonal jump Southeast onto Crown (5,5) must be legal when straight jump is occupied');
});

test('CROWNLOCK prevents sealing Crown OR blocking any single active player route to Crown', () => {
  const s = createCrownlockState({ nowMs: 1000 });
  // Isolate Green at corner (0,0) with 3 walls leaving only 1 exit edge; attempting to close the last exit must fail even though Red/Blue/Yellow still have routes!
  s.players[3].pos = { r: 0, c: 0 };
  s.barricades = [{ row: 0, col: 0, dir: 'V' }];
  assert.equal(
    isLegalCrownlockBarricade(s, { row: 1, col: 0, dir: 'H' }, 0),
    false,
    'Must reject wall that eliminates Green’s only path to Crown even if Red/Blue/Yellow remain open'
  );
});

test('CROWNLOCK resignations & timeouts clear eliminated pawn, skip turn cleanly, and crown last player', () => {
  let s = createCrownlockState({ nowMs: 1000 });
  // Put Blue adjacent to Red, then Blue resigns -> Blue's pawn is cleared so Red is unblocked!
  s = eliminateCrownlockPlayer(s, 1, 'resigned', 2000);
  assert.equal(s.players[1].eliminated, true);
  assert.equal(s.players[1].pos, null);
  assert.equal(s.status, 'active');

  // Red moves -> turn rotates from 0 straight to 2 (skipping eliminated seat 1)
  s = applyCrownlockAction(s, 0, { type: 'move', r: 1, c: 5 }, 3000);
  assert.equal(s.currentTurn, 2);

  // Eliminate Yellow (timeout) and Green (disconnected) -> Red wins as last player standing!
  s = eliminateCrownlockPlayer(s, 2, 'timeout', 4000);
  assert.equal(s.currentTurn, 3);
  s = eliminateCrownlockPlayer(s, 3, 'disconnected', 5000);
  assert.equal(s.status, 'finished');
  assert.equal(s.winnerIndex, 0);
  assert.equal(s.winReason, 'last_player_standing');
});

test('Strategy Bot chooses legal actions in both PATHLOCK and CROWNLOCK without blocking paths', () => {
  let p = createPathlockState({ nowMs: 1000 });
  for (let turn = 0; turn < 12 && p.status === 'active'; turn++) {
    const act = chooseStrategyBotAction(p, p.currentTurn, 'medium');
    assert.ok(act, 'PATHLOCK bot returned null action');
    p = applyPathlockAction(p, p.currentTurn, act, 1000 + turn * 500);
  }

  let c = createCrownlockState({ nowMs: 1000 });
  for (let turn = 0; turn < 16 && c.status === 'active'; turn++) {
    const act = chooseStrategyBotAction(c, c.currentTurn, 'medium');
    assert.ok(act, 'CROWNLOCK bot returned null action');
    c = applyCrownlockAction(c, c.currentTurn, act, 1000 + turn * 500);
  }
});

test('CROWNLOCK wall-blocked straight jump opens legal diagonal jumps and sealing Crown itself is rejected', () => {
  const s = createCrownlockState({ nowMs: 1000 });
  s.players[0].pos = { r: 3, c: 5 };
  s.players[1].pos = { r: 4, c: 5 };
  // Wall immediately South of East player (row 4..5 between (4,5) and (5,5)) forces diagonal jump around P1
  s.barricades = [{ row: 4, col: 5, dir: 'H' }];
  const redMoves = getLegalCrownlockMoves(s, 0);
  assert.ok(!redMoves.some((m) => m.r === 5 && m.c === 5), 'Cannot straight-jump through wall behind opponent');
  assert.ok(redMoves.some((m) => m.r === 4 && m.c === 4), 'Diagonal sidestep (4,4) should open');
  assert.ok(redMoves.some((m) => m.r === 4 && m.c === 6), 'Diagonal sidestep (4,6) should open');

  // Surround Crown (5,5) on 3 sides and ensure the final enclosing wall is rejected by 4-player BFS check
  const boxCrown = createCrownlockState({ nowMs: 1000 });
  boxCrown.barricades = [
    { row: 4, col: 4, dir: 'V' },
    { row: 5, col: 4, dir: 'H' },
    { row: 4, col: 5, dir: 'V' }
  ];
  assert.equal(isLegalCrownlockBarricade(boxCrown, { row: 4, col: 4, dir: 'H' }, 0), false);
});

test('CROWNLOCK per-player timer depletion eliminates expired seat & shifts clock', () => {
  let s = createCrownlockState({ turnTimeMs: 30000, nowMs: 1000 });
  s = applyCrownlockAction(s, 0, { type: 'move', r: 1, c: 5 }, 6000);
  assert.equal(s.players[0].remainingMs, 25000);
  assert.equal(s.currentTurn, 1);

  // Eliminate seat 1 for timeout -> turn advances cleanly to seat 2 and remaining active players keep active timers
  s = eliminateCrownlockPlayer(s, 1, 'timeout', 37000);
  assert.equal(s.players[1].eliminated, true);
  assert.equal(s.players[1].eliminateReason, 'timeout');
  assert.equal(s.currentTurn, 2);
  assert.equal(s.status, 'active');
});

test('scoreStrategySubmission enforces authoritative match state and rejects forged/unfinished/missing matches', () => {
  const tourney = { id: 't_strat_1', gameType: 'pathlock', strategyDifficulty: 'medium' };
  const finishedLoss = {
    matchId: 'm_loss',
    tournamentId: 't_strat_1',
    gameType: 'pathlock',
    status: 'finished',
    winnerIdx: 1,
    winReason: 'reached_destination',
    moveCount: 12,
    botDifficulty: 'easy',
    createdAtMs: 1000,
    updatedAtMs: 41000,
    seats: [{ uid: 'u1', isBot: false }, { uid: 'bot:1', isBot: true }],
    players: [
      { index: 0, pos: { r: 4, c: 4 }, goalRow: 0, barricadesRemaining: 7 },
      { index: 1, pos: { r: 8, c: 4 }, goalRow: 8, barricadesRemaining: 8 }
    ]
  };

  assert.throws(() => scoreStrategySubmission(tourney, { _callerUid: 'u1', won: true }, 10, null), /required/);
  assert.throws(() => scoreStrategySubmission(tourney, { _callerUid: 'u1' }, 10, { ...finishedLoss, status: 'active' }), /finished/);
  assert.throws(() => scoreStrategySubmission(tourney, { _callerUid: 'u1' }, 10, { ...finishedLoss, tournamentId: 'other' }), /belong/);
  assert.throws(() => scoreStrategySubmission(tourney, { _callerUid: 'intruder' }, 10, finishedLoss), /seated/);

  const scored = scoreStrategySubmission(
    tourney,
    { _callerUid: 'u1', won: true, outcome: 'win', progress: 100, barricadesUsed: 0, movesCount: 99, difficulty: 'hard' },
    35,
    finishedLoss
  );
  assert.equal(scored.strategyDetails.outcome, 'reached_destination');
  assert.equal(scored.strategyDetails.barricadesUsed, 3);
  assert.equal(scored.strategyDetails.movesCount, 12);
  assert.equal(scored.strategyDetails.difficulty, 'medium');
  assert.equal(scored.progress, 45);
  assert.ok(scored.score <= 260, 'Forged win must still be scored as authoritative loss');

  // Resigned loss returns 0 points, won=false, and caps elapsed time to match clock limit (turnTimeSec * seats)
  const resignedLoss = scoreStrategySubmission(
    { id: 't_strat_1', gameType: 'pathlock', turnTimeSec: 90 },
    { _callerUid: 'u1' },
    999,
    {
      ...finishedLoss,
      turnTimeMs: 90000,
      winReason: 'resignation',
      players: [
        { index: 0, pos: { r: 6, c: 4 }, goalRow: 0, barricadesRemaining: 10, eliminated: true, eliminateReason: 'resigned' },
        { index: 1, pos: { r: 2, c: 4 }, goalRow: 8, barricadesRemaining: 10 }
      ]
    }
  );
  assert.equal(resignedLoss.score, 0);
  assert.equal(resignedLoss.won, false);
  assert.equal(resignedLoss.accuracy, 0);
  assert.equal(resignedLoss.timeElapsed, 180, 'Elapsed time capped to 2P total clock limit (180s)');
});

console.log(`\nALL STRATEGY ENGINE TESTS PASSED (${passed} suites).`);
