import {readFileSync} from 'node:fs';

// The visible campus edition and the version of a downloadable build are independent.
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
export const version = pkg.version;
if (typeof version !== 'string' || !/^(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}$/.test(version)) {
  throw new Error('Expected a numeric major.minor.patch version in package.json');
}
export const title = '珞珈漫游·校园版' + version;
export const offlineName = title + '.html';
