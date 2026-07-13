// Minimal type shim for sql.js (the package ships no bundled .d.ts we resolve here).
declare module "sql.js" {
  export interface Statement {
    bind(params?: any[]): void;
    step(): boolean;
    getAsObject(): Record<string, any>;
    free(): void;
  }
  export interface Database {
    prepare(sql: string): Statement;
    run(sql: string, params?: any[]): void;
    export(): Uint8Array;
  }
  export interface SqlJsConfig {
    wasmBinary?: ArrayBuffer | Uint8Array;
    locateFile?: (file: string) => string;
  }
  export default function initSqlJs(
    config?: SqlJsConfig
  ): Promise<{ Database: new (data?: Uint8Array) => Database }>;
}
