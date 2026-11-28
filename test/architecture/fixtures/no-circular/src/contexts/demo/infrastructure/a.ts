// Fixture: a.ts and b.ts import each other, which violates `no-circular`.
import { b } from './b';

export const a = (): string => b();
