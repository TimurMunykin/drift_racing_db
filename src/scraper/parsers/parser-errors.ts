export class ParserStructureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParserStructureError';
  }
}
