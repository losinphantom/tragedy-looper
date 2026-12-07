export type Check = (value: unknown) => boolean;
type Shape<T> = { readonly [K in keyof T]-?: Check };

export const boolean: Check = (value) => typeof value === 'boolean';
export const integer = (min: number, max = Number.MAX_SAFE_INTEGER): Check =>
  (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
export const natural = integer(0);
export const positive = integer(1);
export const text = (min: number, max: number): Check =>
  (value) => typeof value === 'string' && value.length >= min && value.length <= max;
export const id = text(1, 128);
export const oneOf = (values: readonly unknown[]): Check => (value) => values.includes(value);
export const optional = (check: Check): Check => (value) => value === undefined || check(value);
export const array = (check: Check, max = Number.MAX_SAFE_INTEGER): Check =>
  (value) => Array.isArray(value) && value.length <= max && value.every(check);
export const union = (...checks: readonly Check[]): Check => (value) => checks.some((check) => check(value));

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const record = (key: Check, check: Check): Check => (value) =>
  isObject(value) && Object.entries(value).every(([name, entry]) => key(name) && check(entry));

/** 使用完整字段清单校验对象，拒绝未知属性，也不从原型读取字段。 */
export function shape<T>(fields: Shape<T>): Check {
  const checks = Object.entries(fields) as [string, Check][];
  return (value) => isObject(value) &&
    Object.keys(value).every((key) => Object.hasOwn(fields, key)) &&
    checks.every(([key, check]) => check(Object.hasOwn(value, key) ? value[key] : undefined));
}

export function variants<T extends { type: string }>(
  variantsByType: { [K in T['type']]: Shape<Omit<Extract<T, { type: K }>, 'type'>> },
): (value: unknown) => value is T {
  const checks = new Map(Object.entries(variantsByType).map(([type, fields]) => [
    type, shape({ ...(fields as object), type: oneOf([type]) }),
  ]));
  return (value): value is T =>
    isObject(value) && typeof value.type === 'string' && Boolean(checks.get(value.type)?.(value));
}
