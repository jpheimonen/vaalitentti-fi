/**
 * Constituency (vaalipiiri / electoral district) types.
 */

/** An electoral district. */
export interface Constituency {
  /** Official name of the constituency. */
  name: string;

  /** URL-friendly identifier. */
  slug: string;

  /** Geographic region or area description. */
  region?: string;
}
