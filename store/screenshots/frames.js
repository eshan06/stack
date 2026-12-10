// The six App Store frames, in the order the store shows them: capture file name, the two-line
// headline over it, and the capture's alt text. frame.html renders them and the listing test checks them.
var STORE_FRAMES = [
  ['01-home', 'Your gym stack,<br>optimized.', 'Home: the stack score, the one swap that raises it most, and this week.'],
  ['02-score', 'Scan it, see<br>the score.', 'A protein powder scored: Clean 42, Gains 76, and what cost it points.'],
  ['03-swap', 'Swap for a<br>cleaner one.', 'Cleaner powders for it, cheapest per gram of protein first.'],
  ['04-stack', 'Build your<br>stack.', 'The stack: six products, each with its scores and its swap.'],
  ['05-progress', 'Watch your<br>score climb.', 'Progress: 12 weeks of scans, the stack score stepping up beside them.'],
  ['06-month', 'Watch the gains<br>multiply.', 'The monthly check-in: the stack score a month on, and what moved it.'],
];
if (typeof module !== 'undefined') module.exports = STORE_FRAMES;
