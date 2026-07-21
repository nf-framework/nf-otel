declare module '@nfjs/core' {
  export const config: Record<string, unknown>;
}

declare module '@nfjs/logger' {
  export interface NfjsOtelLogger {
    log(level: string, message: string, metadata?: Record<string, unknown>): void;
  }

  export interface NfjsLogEvent {
    meta?: Record<string, unknown>;
  }

  export interface NfjsLogEventPatch {
    meta: Record<string, unknown>;
  }

  export interface NfjsLoggerInterceptor {
    name: string;
    beforeWrite(event: NfjsLogEvent): NfjsLogEventPatch;
  }

  export function getLogger(name: string): NfjsOtelLogger;
  export function addGlobalLoggerInterceptor(interceptor: NfjsLoggerInterceptor): void;
}
