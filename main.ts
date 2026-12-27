// BotArena bidding strategy — short note on how it chooses a bid.
//
// Each line is one moment: `order size ceiling capacity seat`.
// Cost is 3 points per capacity unit, so a bid must be an integer
// strictly above 3*size, at most the ceiling, and the order must fit
// in the capacity left; otherwise the only legal move is `pass`.
//
// When a valid bid exists, the price is set by margin per unit:
//   * capacity is compared with the orders still to come (including
//     this one). Plentiful capacity bids close to cost to actually win
//     orders before the capacity expires unused; scarce capacity asks
//     a fatter margin, because every unit spent now is a unit that
//     cannot take a later, better-paid order.
//   * a thin ceiling (little room above cost) is taken near the floor
//     rather than left to the opponent, while a fat ceiling leaves
//     room to ask more and still stay well under it.
//   * seat 2 loses ties to seat 1, so it shades one point lower when
//     there is room to do so; seat 1 keeps the extra point.
//   * a nearly-exhausted bot early in the duel passes on a 1-point
//     margin instead of spending its last units for almost nothing,
//     unless the duel is nearly over and the units would expire.
// The strategy is a pure function of the line: no randomness, no
// clock, no state carried between moments, so two runs on the same
// input write byte-identical answers.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const COST_PER_UNIT = 3;
const TOTAL_ORDERS = 30;

function clamp(value: number, low: number, high: number): number {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

// Margin (points above cost, per capacity unit) the bot asks for,
// before the ceiling caps it. Capacity per remaining order drives it:
// at 24 units for 30 orders the bot can take only part of the duel,
// so early capacity is precious; near the end leftover units are
// worthless, so the ask falls toward the minimum.
function marginPerUnit(capacity: number, ordersLeft: number): number {
  const perOrder = capacity / Math.max(1, ordersLeft);
  if (perOrder >= 2.4) return 0.35; // plenty: win volume, thin margin
  if (perOrder >= 1.6) return 0.7;
  if (perOrder >= 1.0) return 1.1;
  if (perOrder >= 0.55) return 1.6;
  return 2.2; // scarce: only sell units dearly
}

function decide(
  order: number,
  size: number,
  ceiling: number,
  capacity: number,
  seat: number,
): string {
  const cost = COST_PER_UNIT * size;
  const floor = cost + 1; // lowest valid bid: strictly above cost
  if (size > capacity) return "pass"; // order does not fit
  if (ceiling < floor) return "pass"; // ceiling at or below cost

  const ordersLeft = TOTAL_ORDERS - order + 1;
  const room = ceiling - floor; // points of headroom above the floor

  // Save the last units for a better order when this one pays the
  // bare minimum and there is still duel left to spend them in.
  if (room === 0 && capacity <= size + 1 && ordersLeft > 6) {
    return "pass";
  }

  // Endgame: capacity that cannot possibly be spent in the orders
  // left (at most 5 units an order) is worth nothing if kept, so
  // when this order is one of the last chances to use it, drop the
  // ask to the floor and simply win the order.
  const maxSpendableLater = 5 * (ordersLeft - 1);
  const expiring = capacity - size > maxSpendableLater;
  const margin = expiring ? 1 : Math.max(1, Math.round(marginPerUnit(capacity, ordersLeft) * size));
  const ask = cost + margin;
  let bid = clamp(ask, floor, ceiling);

  // Seat 2 loses equal bids, so undercut its own ask by one point
  // whenever that stays a valid bid.
  if (seat === 2 && bid > floor) bid -= 1;

  // Final safety net: never emit anything but a valid bid.
  if (bid < floor) bid = floor;
  if (bid > ceiling) bid = ceiling;
  return String(bid);
}

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const inputName = readdirSync(inputDir).find((name) => name.endsWith(".in"));
  if (!inputName) return;
  const text = readFileSync(join(inputDir, inputName), "utf8");
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  const count = Number.parseInt(lines[0], 10);
  const answers: string[] = [];
  for (let i = 0; i < count; i++) {
    const parts = lines[i + 1].trim().split(/\s+/).map(Number);
    answers.push(decide(parts[0], parts[1], parts[2], parts[3], parts[4]));
  }
  const outputName = inputName.replace(/\.in$/, ".out");
  writeFileSync(join(outputDir, outputName), answers.join("\n") + "\n");
}

main();
