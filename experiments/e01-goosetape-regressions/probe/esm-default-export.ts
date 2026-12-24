// #27 probe: compiled by checks/issue-27.ts, never run. If the ESM typings resolve, the
// assignment below is a type error (a client is not a number); if they collapse to `any`, it compiles.
import Ductape from '@ductape/sdk';

const client = new Ductape({ accessKey: 'x' });
export const notANumber: number = client;
