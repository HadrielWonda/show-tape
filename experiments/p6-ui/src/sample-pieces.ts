import { accessTag } from '@showtape/p2-commerce/provider-app';
import { PAYSTACK } from '@showtape/p2-commerce/providers';

/** The files of a UI piece, by name. */
export type Piece = Readonly<Record<string, string>>;

/*
 * Published versions can never be changed or deleted, so what these return for a version must stay the
 * same for ever. Publishing the same content again is harmless, which keeps the experiment repeatable.
 */
const COLOURS: Readonly<Record<string, string>> = { '1.0.0': '#c8371b', '1.1.0': '#1b6ec8' };

export const TOKENS = 'showtape-tokens';
export const PRICE = 'showtape-price';

/** The accent colour of a version of the tokens. */
export const accentOf = (version: string): string => COLOURS[version] ?? '#000000';

/** Design tokens: a stylesheet, and the same colour for code. */
export function tokens(version: string, accent = accentOf(version)): Piece {
  return {
    'ui.json': JSON.stringify({
      name: TOKENS,
      version,
      framework: 'javascript',
      entry: 'index.ts',
      description: "ShowTape's colours and spacing",
      peerDependencies: {},
    }),
    'index.ts': `import './tokens.css';\n\nexport const accent = '${accent}';\n`,
    'tokens.css': `:root {\n  --showtape-accent: ${accent};\n}\n`,
  };
}

/** A React component that uses the tokens of the same version. */
export function price(version: string): Piece {
  return {
    'ui.json': JSON.stringify({
      name: PRICE,
      version,
      framework: 'react',
      entry: 'index.tsx',
      description: 'A price in naira',
      peerDependencies: { react: '>=18' },
      uses: { [TOKENS]: version },
      requires: { actions: [{ app: accessTag(PAYSTACK), action: 'charge' }] },
    }),
    'index.tsx': `import { accent } from '#ui/${TOKENS}';

export interface PriceProps {
  readonly kobo: number;
}

/** A price in naira, from an amount in kobo. */
export function Price({ kobo }: PriceProps) {
  return <strong style={{ color: accent }}>{\`₦\${(kobo / 100).toLocaleString('en-NG')}\`}</strong>;
}
`,
  };
}

/** A plain piece with the given code, which is never published. */
export function draft(code: string): Piece {
  return {
    'ui.json': JSON.stringify({
      name: 'showtape-draft',
      version: '1.0.0',
      framework: 'javascript',
      entry: 'index.ts',
      peerDependencies: {},
    }),
    'index.ts': code,
  };
}
