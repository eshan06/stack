/** Allows at most `limit` takes in any `windowMs` window. */
export class SlidingWindowLimiter {
  private readonly taken: number[] = [];

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  tryTake(): boolean {
    const t = this.now();
    while (this.taken.length > 0 && t - this.taken[0] >= this.windowMs) this.taken.shift();
    if (this.taken.length >= this.limit) return false;
    this.taken.push(t);
    return true;
  }
}
