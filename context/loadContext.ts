import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { IContext } from './IContext';

/** Where a context came from, so synth can say which file it used */
export type LoadedContext = { context: IContext; file: string; example: boolean };

/**
 * The context for a landscape: `context/<landscape>.context.json`, else `context/context.json`. Both are git-ignored
 * (PLAN.md, A12). With neither, `context/example.context.json` is used, with a warning, so a fresh clone can still
 * synthesize; it holds placeholder values only and must never be deployed.
 */
export const loadContext = (landscape?: string, directory: string = __dirname): LoadedContext => {
  const candidates = [
    ...(landscape ? [`${landscape}.context.json`] : []),
    'context.json'
  ];
  for (const name of candidates) {
    const file = join(directory, name);
    if (existsSync(file)) {
      return { context: JSON.parse(readFileSync(file, 'utf-8')) as IContext, file, example: false };
    }
  }
  const file = join(directory, 'example.context.json');
  return { context: JSON.parse(readFileSync(file, 'utf-8')) as IContext, file, example: true };
};
