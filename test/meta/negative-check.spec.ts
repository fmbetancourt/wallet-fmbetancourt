// Temporary: proves the coverage gate blocks merges (quickstart.md V8 step 3). Reverted.
describe('negative check', () => {
  it('fails on purpose', () => {
    expect(1 + 1).toBe(3);
  });
});
