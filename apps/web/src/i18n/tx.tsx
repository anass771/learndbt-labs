import { Fragment, type ReactNode } from 'react';
import { t } from './index';

/**
 * A translated sentence with elements inside it: tx('Read {0} to continue', <b>{title}</b>).
 * The sentence is translated as a whole, so the word order can change between languages.
 */
export function tx(key: string, ...parts: ReactNode[]): ReactNode {
  const pieces = t(key).split(/(\{\d+\})/);
  return <>{pieces.map((p, i) => { const m = p.match(/^\{(\d+)\}$/); return m ? <Fragment key={i}>{parts[+m[1]]}</Fragment> : p; })}</>;
}
