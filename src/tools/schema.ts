import { z } from "zod/v4";

/**
 * Simple Zod-to-JSON-Schema converter for tool definitions.
 * Handles the subset of Zod types used in our tool schemas.
 */
export function zodToJsonSchema(schema: z.ZodType): Record<string, unknown> {
  return convertType(schema);
}

function convertType(schema: z.ZodType): Record<string, unknown> {
  // Unwrap defaults, optionals, etc.
  const def = (schema as any)._zod;

  if (!def) {
    return { type: "object" };
  }

  const typeName = def.def?.type ?? def.def?.typeName;

  // Handle by checking instance types
  if (schema instanceof z.ZodObject) {
    return convertObject(schema);
  }
  if (schema instanceof z.ZodString) {
    const result: Record<string, unknown> = { type: "string" };
    if (schema.description) result.description = schema.description;
    return result;
  }
  if (schema instanceof z.ZodNumber) {
    const result: Record<string, unknown> = { type: "number" };
    if (schema.description) result.description = schema.description;
    return result;
  }
  if (schema instanceof z.ZodBoolean) {
    const result: Record<string, unknown> = { type: "boolean" };
    if (schema.description) result.description = schema.description;
    return result;
  }
  if (schema instanceof z.ZodArray) {
    const items = convertType((schema as any)._zod.def.element);
    const result: Record<string, unknown> = { type: "array", items };
    if (schema.description) result.description = schema.description;
    return result;
  }
  if (schema instanceof z.ZodOptional) {
    return convertType((schema as any)._zod.def.innerType);
  }
  if (schema instanceof z.ZodDefault) {
    const inner = convertType((schema as any)._zod.def.innerType);
    inner.default = (schema as any)._zod.def.defaultValue;
    return inner;
  }
  if (schema instanceof z.ZodEnum) {
    return { type: "string", enum: (schema as any)._zod.def.entries };
  }

  // Fallback
  return { type: "object" };
}

function convertObject(schema: z.ZodObject<any>): Record<string, unknown> {
  const shape = schema.shape as Record<string, z.ZodType>;
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const [key, value] of Object.entries(shape)) {
    properties[key] = convertType(value);

    // Check if the field is required (not optional, not defaulted)
    if (!(value instanceof z.ZodOptional) && !(value instanceof z.ZodDefault)) {
      required.push(key);
    }
  }

  const result: Record<string, unknown> = {
    type: "object",
    properties,
  };

  if (required.length > 0) {
    result.required = required;
  }

  if (schema.description) {
    result.description = schema.description;
  }

  return result;
}
