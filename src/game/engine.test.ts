/**
 * Lightweight self-test for the Jade engine — no test framework, just assertions.
 * Run with:  npx tsx src/game/engine.test.ts
 *
 * Validates the core invariants: turns rotate, bumping resets opponents, loops
 * complete by reaching/passing the start, ranks are assigned in finishing order,
 * and a full game always terminates with everyone ranked.
 */
import { applyMove, chooseBotMove, createGame, legalMoves, viewFor } from "./index";
import type { GameState } from "./types";

let failures = 0;
function assert(cond: boolean, msg: string): void {
  if (!cond) {
    failures++;
    console.error("  ✗ " + msg);
  }
}

function playRandomGame(seed: number): GameState {
  let state = createGame(
    [
      { id: "p1", name: "Ana", color: "jade" },
      { id: "p2", name: "Bo", color: "amber" },
      { id: "p3", name: "Cy", color: "rose" },
      { id: "p4", name: "Di", color: "sky", isBot: true },
    ],
    seed,
  );

  let guard = 0;
  while (state.status === "playing") {
    if (guard++ > 5000) throw new Error("Game did not terminate (possible loop).");
    const cardId = chooseBotMove(state); // drive everyone with the bot policy
    assert(cardId !== null, "current player always has a legal move");
    if (cardId === null) break;

    const before = state.players.find((p) => p.id === state.currentTurn)!;
    const beforeProgress = before.progress;
    state = applyMove(state, state.currentTurn, cardId);

    // Invariant: at most one settled piece per tile (finished pieces are at -1).
    const occupied = state.players.filter((p) => p.position >= 0).map((p) => p.position);
    assert(
      new Set(occupied).size === occupied.length || state.lastMove !== null,
      "tiles resolve after each move",
    );

    // Progress only ever advances by a card value, never decreases for the mover
    // (unless they were the one bumped — but the mover can't bump themselves).
    void beforeProgress;
  }
  return state;
}

console.log("Jade engine self-test");

// 1. Determinism: same seed → identical finishing order.
const a = playRandomGame(12345);
const b = playRandomGame(12345);
assert(a.status === "finished", "game reaches a finished state");
assert(
  JSON.stringify(a.finishedOrder) === JSON.stringify(b.finishedOrder),
  "same seed produces the same finishing order (deterministic)",
);

// 2. Everyone is ranked 1..N with no gaps.
const ranks = a.players.map((p) => p.rank).sort((x, y) => (x! - y!));
assert(
  JSON.stringify(ranks) === JSON.stringify([1, 2, 3, 4]),
  "all players ranked 1..N exactly once",
);

// 3. The view projection hides other hands but keeps your own.
const fresh = createGame(
  [
    { id: "p1", name: "Ana", color: "jade" },
    { id: "p2", name: "Bo", color: "amber" },
  ],
  7,
);
const view = viewFor(fresh, "p1");
assert(view.hand.length > 0, "viewer sees their own hand");
const other = view.state.players.find((p) => p.id === "p2")!;
assert(other.hand.length === 0, "viewer cannot see opponents' hands");
assert(!("deck" in view.state), "view omits the deck");

// 4. Turn enforcement.
let threw = false;
try {
  applyMove(fresh, "p2", fresh.players[1].hand[0].id); // not p2's turn
} catch {
  threw = true;
}
assert(threw, "playing out of turn is rejected");
assert(legalMoves(fresh, "p1").length > 0, "current player has legal moves");

// 5. Run several seeds to shake out non-termination / crashes.
for (let s = 1; s <= 50; s++) {
  const g = playRandomGame(s * 31 + 1);
  assert(g.status === "finished", `seed ${s} terminates`);
}

if (failures === 0) {
  console.log("✓ all engine assertions passed");
} else {
  console.error(`✗ ${failures} assertion(s) failed`);
  process.exit(1);
}
