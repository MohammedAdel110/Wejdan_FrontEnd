import type { components, paths } from './generated/schema';

export type ApiPaths = paths;
export type ApiComponents = components;
export type ApiSchemas = components['schemas'];

/**
 * Standard paginated response contract returned by Gallery.Api list endpoints.
 */
export interface PagedResponse<T> {
  readonly items: readonly T[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}
