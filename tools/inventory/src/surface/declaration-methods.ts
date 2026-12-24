import ts from 'typescript';
import type { PublicMethod } from './public-method.js';

/**
 * Reads the exported classes and interfaces of one `.d.ts` file and returns their public
 * methods: method declarations, plus properties whose type is a function. Syntax only; no
 * type checker is needed because declaration files spell every member out.
 *
 * @param fileName - The declaration file's name, used for parsing only.
 * @param source - The file's text.
 * @param namespace - The namespace to record, such as `features/types`.
 * @returns The methods found, in file order.
 */
export function readDeclarationMethods(fileName: string, source: string, namespace: string): PublicMethod[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  return file.statements
    .filter(isExportedTypeDeclaration)
    .flatMap((declaration) => methodsOf(declaration, namespace));
}

type TypeDeclaration = ts.ClassDeclaration | ts.InterfaceDeclaration;

function isExportedTypeDeclaration(statement: ts.Statement): statement is TypeDeclaration {
  const isType = ts.isClassDeclaration(statement) || ts.isInterfaceDeclaration(statement);
  return isType && statement.name !== undefined && hasModifier(statement, ts.SyntaxKind.ExportKeyword);
}

function methodsOf(declaration: TypeDeclaration, namespace: string): PublicMethod[] {
  return membersOf(declaration.members, declaration.name?.text ?? '', namespace);
}

/**
 * Reads callable members, and walks into object-literal properties: the SDK's client declares
 * its entry points as `product: { create: (...) => ...; environments: { ... } }`. A literal
 * hanging off a root-level type takes the property name as its namespace, so `Ductape.product`
 * maps to the products capability instead of to internal plumbing.
 */
function membersOf(members: ts.NodeArray<ts.Node>, typeName: string, namespace: string): PublicMethod[] {
  const callables = members.filter(isPublicCallableMember).map((member) => ({
    namespace,
    typeName,
    methodName: memberName(member),
    signature: compactSignature(member),
  }));
  const nested = members.filter(isObjectLiteralProperty).flatMap((member) => {
    const name = memberName(member);
    const literal = (member as ts.PropertySignature).type as ts.TypeLiteralNode;
    return membersOf(literal.members, `${typeName}.${name}`, namespace === '(root)' ? name : namespace);
  });
  return [...callables, ...nested];
}

function isObjectLiteralProperty(member: ts.Node): boolean {
  const isProperty = ts.isPropertyDeclaration(member) || ts.isPropertySignature(member);
  return isProperty && member.type !== undefined && ts.isTypeLiteralNode(member.type) && !isHidden(member);
}

function isPublicCallableMember(member: ts.Node): boolean {
  return (isMethod(member) || isFunctionProperty(member)) && !isHidden(member) && memberName(member) !== '';
}

function isMethod(member: ts.Node): boolean {
  return ts.isMethodDeclaration(member) || ts.isMethodSignature(member);
}

function isFunctionProperty(member: ts.Node): boolean {
  const isProperty = ts.isPropertyDeclaration(member) || ts.isPropertySignature(member);
  return isProperty && member.type !== undefined && ts.isFunctionTypeNode(member.type);
}

function isHidden(member: ts.Node): boolean {
  const name = memberName(member);
  return (
    hasModifier(member, ts.SyntaxKind.PrivateKeyword) ||
    hasModifier(member, ts.SyntaxKind.ProtectedKeyword) ||
    name.startsWith('#')
  );
}

function memberName(member: ts.Node): string {
  const name = (member as { name?: ts.PropertyName }).name;
  return name !== undefined && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : '';
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return (
    ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind)
  );
}

const SIGNATURE_LIMIT = 240;

function compactSignature(member: ts.Node): string {
  const text = member.getText().replace(/\s+/g, ' ').replace(/;$/, '');
  return text.length <= SIGNATURE_LIMIT ? text : `${text.slice(0, SIGNATURE_LIMIT)}...`;
}
