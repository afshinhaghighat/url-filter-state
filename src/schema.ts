import type { z } from 'zod';

/** Zod v4 schema shape as seen through its internal definition (stable across `zod` and `zod/mini`). */
interface ZodInternals {
  _zod: {
    def: {
      type: string;
      innerType?: z.ZodType;
      in?: z.ZodType;
      element?: z.ZodType;
    };
  };
}

/** Wrapper types that do not change whether a field is a single value or a repeated one. */
const WRAPPERS = new Set([
  'default',
  'prefault',
  'optional',
  'nullable',
  'nonoptional',
  'catch',
  'readonly',
]);

function def(schema: z.ZodType) {
  return (schema as unknown as ZodInternals)._zod.def;
}

/** Strips default/optional/catch/… wrappers and pipes until the schema that actually receives the URL value. */
export function unwrap(schema: z.ZodType): z.ZodType {
  let current = schema;
  for (let i = 0; i < 32; i++) {
    const d = def(current);
    if (WRAPPERS.has(d.type) && d.innerType) {
      current = d.innerType;
    } else if (d.type === 'pipe' && d.in) {
      current = d.in;
    } else {
      return current;
    }
  }
  return current;
}

/** Returns the element schema when the field is a `z.array(...)` (possibly wrapped), otherwise `undefined`. */
export function arrayElement(schema: z.ZodType): z.ZodType | undefined {
  const base = unwrap(schema);
  const d = def(base);
  return d.type === 'array' ? d.element : undefined;
}
