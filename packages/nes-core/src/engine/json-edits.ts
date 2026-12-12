import ts from 'typescript';
import { parseContractJson } from '../contracts/structural.js';

/**
 * Parse bounded JSONC as data, rejecting duplicate and unsafe keys before conversion.
 * @throws Error when input is malformed, unsafe, too large or nested beyond the supported limit.
 */
export function readJsonObject(path: string, text: string): Record<string, unknown> {
  if (Buffer.byteLength(text) > 2 * 1_048_576) throw new Error(path + ' exceeds 2 MiB.');
  const source = ts.parseJsonText(path, text);
  function inspect(node: ts.Node, depth: number): void {
    if (depth > 64) throw new Error('JSON nesting exceeds 64.');
    if (ts.isObjectLiteralExpression(node)) {
      const keys = new Set<string>();
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property) || !ts.isStringLiteral(property.name)) throw new Error('Expected quoted JSON keys.');
        const key = property.name.text;
        if (keys.has(key) || ['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('Duplicate or unsafe JSON key: ' + key);
        keys.add(key);
      }
    }
    ts.forEachChild(node, child => { inspect(child, depth + 1); });
  }
  inspect(source, 0);
  const converted = ts.parseConfigFileTextToJson(path, text);
  if (converted.error) throw new Error('Invalid JSONC: ' + path);
  const parsed = parseContractJson(JSON.stringify(converted.config), { maxBytes: 2 * 1_048_576 });
  if (!parsed.valid || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) throw new Error('Expected a JSON object: ' + path);
  return parsed.value as Record<string, unknown>;
}

/**
 * Edit only JSON property values or insertion points, retaining comments and unrelated formatting.
 * @throws Error when the document is unsafe or a parent property is not an object.
 */
export function setJsonProperty(path: string, original: string, keys: readonly string[], value: unknown): string {
  readJsonObject(path, original);
  const source = ts.parseJsonText(path, original);
  const root = (source.statements[0] as ts.ExpressionStatement | undefined)?.expression;
  if (!root || !ts.isObjectLiteralExpression(root)) throw new Error('Expected a JSON object.');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const unit = /\n([\t ]+)"/.exec(original)?.[1] ?? '  ';
  let object = root;
  for (let index = 0; index < keys.length; index++) {
    const key = keys[index]!;
    const property = object.properties.find(p => ts.isPropertyAssignment(p) && ts.isStringLiteral(p.name) && p.name.text === key) as ts.PropertyAssignment | undefined;
    if (index < keys.length - 1 && property) {
      if (!ts.isObjectLiteralExpression(property.initializer)) throw new Error('Expected object at ' + keys.slice(0, index + 1).join('.'));
      object = property.initializer;
      continue;
    }
    let next = value;
    for (let nested = keys.length - 1; nested > index; nested--) next = { [keys[nested]!]: next };
    const base = unit.repeat(index);
    const indent = base + unit;
    const content = JSON.stringify(next, null, unit).replaceAll('\n', eol + indent);
    if (property) return original.slice(0, property.initializer.getStart(source)) + content + original.slice(property.initializer.end);
    const last = object.properties.at(-1);
    const close = object.end - 1;
    const trailingComma = object.properties.hasTrailingComma;
    let text = original.slice(0, close) + eol + indent + JSON.stringify(key) + ': ' + content + (trailingComma ? ',' : '') + eol + base + original.slice(close);
    if (last && !trailingComma) text = text.slice(0, last.end) + ',' + text.slice(last.end);
    return text;
  }
  return original;
}
