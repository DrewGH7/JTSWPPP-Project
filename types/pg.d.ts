/**
 * Minimal pg type declarations for the JT-SWPPP project.
 * Replace this file by running `pnpm add -D @types/pg` to get the full official types.
 */
declare module 'pg' {
    export interface QueryResult<R = Record<string, unknown>> {
        rows: R[];
        rowCount: number | null;
        command: string;
        oid: number;
        fields: Array<{ name: string; dataTypeID: number }>;
    }

    export interface PoolClient {
        query<R = Record<string, unknown>>(
            text: string,
            values?: unknown[],
        ): Promise<QueryResult<R>>;
        release(err?: Error | boolean): void;
    }

    export interface PoolConfig {
        connectionString?: string;
        host?: string;
        port?: number;
        database?: string;
        user?: string;
        password?: string;
        ssl?: boolean | { rejectUnauthorized?: boolean };
        max?: number;
        idleTimeoutMillis?: number;
        connectionTimeoutMillis?: number;
    }

    export class Pool {
        constructor(config?: PoolConfig);
        connect(): Promise<PoolClient>;
        end(): Promise<void>;
        query<R = Record<string, unknown>>(
            text: string,
            values?: unknown[],
        ): Promise<QueryResult<R>>;
    }
}
