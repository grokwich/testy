declare module '@babel/helper-plugin-utils' {
    export function declare<T>(fn: (api: any, options?: T) => any): any;
}

declare module '@babel/core' {
    export function transformSync(code: string, options?: any): { code?: string } | null;
}
