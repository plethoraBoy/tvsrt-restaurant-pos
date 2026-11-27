declare module "better-sqlite3" {
  interface Statement {
    run(...params: unknown[]): unknown;
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
  }

  interface Transaction {
    (): void;
  }

  interface Database {
    pragma(name: string): unknown;
    exec(sql: string): void;
    prepare(sql: string): Statement;
    transaction(fn: () => void): Transaction;
    close(): void;
  }

  const Database: new (filename: string) => Database;
  export default Database;
}
