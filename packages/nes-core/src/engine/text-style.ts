import { matchesGlob } from 'node:path';
import type { ProjectSnapshot } from './project.js';

/** Resolve root-level text conventions for new configuration files; artifacts retain Registry bytes. */
export function newTextStyle(project: ProjectSnapshot, path: string): { eol: string; indent: string; finalNewline: boolean } {
  const samples = project.files.filter(file => /\.(json|m?[jt]s)$/.test(file)).slice(0, 20).map(file => project.read(file) ?? '');
  const crlf = samples.filter(text => text.includes('\r\n')).length;
  const lf = samples.filter(text => /(?<!\r)\n/.test(text)).length;
  const indents = samples.map(text => /\n([\t ]+)\S/.exec(text)?.[1]).filter((value): value is string => Boolean(value));
  const settings: Record<string, string> = {};
  let active = false;
  for (const raw of (project.read('.editorconfig') ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#') || line.startsWith(';')) continue;
    const section = /^\[(.+)\]$/.exec(line);
    if (section) { const glob = section[1]!.replace(/^\//, ''); active = matchesGlob(path, glob) || (!glob.includes('/') && matchesGlob(path.split('/').at(-1)!, glob)); continue; }
    const setting = /^([a-z_]+)\s*=\s*(\S+)$/i.exec(line);
    if (active && setting) settings[setting[1]!.toLowerCase()] = setting[2]!.toLowerCase();
  }
  let eol = settings.end_of_line === 'crlf' ? '\r\n' : settings.end_of_line === 'lf' ? '\n' : crlf > lf ? '\r\n' : '\n';
  for (const raw of (project.read('.gitattributes') ?? '').split(/\r?\n/)) {
    const [glob, ...attributes] = raw.trim().split(/\s+/);
    if (!glob || glob.startsWith('#') || !matchesGlob(path, glob)) continue;
    if (attributes.includes('eol=lf')) eol = '\n';
    if (attributes.includes('eol=crlf')) eol = '\r\n';
  }
  const size = Number(settings.indent_size);
  const indent = settings.indent_style === 'tab' ? '\t' : Number.isInteger(size) && size > 0 && size <= 16 ? ' '.repeat(size) : indents[0] ?? '  ';
  return { eol, indent, finalNewline: settings.insert_final_newline !== 'false' };
}

export function styleNewText(project: ProjectSnapshot, path: string, text: string): string {
  const style = newTextStyle(project, path);
  let content = text.replace(/\r\n/g, '\n').replace(/^( +)/gm, spaces => style.indent.repeat(Math.floor(spaces.length / 2))).replaceAll('\n', style.eol);
  if (!style.finalNewline) content = content.replace(/\r?\n$/, '');
  return content;
}
