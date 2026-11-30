// Recorded responses contain enums as strings, e.g. "OFFERS"
export type EnumsAsStrings<T> = 0 extends 1 & T
  ? T // fields typed `any` stay unchanged
  : T extends string
  ? `${T}`
  : T extends object
  ? { [K in keyof T]: EnumsAsStrings<T[K]> }
  : T;
