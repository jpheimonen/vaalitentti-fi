/**
 * Search page — server component that loads the search index at build time
 * and passes it to the client-side search interface.
 */

import type { Metadata } from 'next';
import { getSearchIndexData } from '@/lib/content-loader';
import { SearchPageClient } from './SearchPageClient';

export const metadata: Metadata = {
  title: 'Search Candidates — VAALITENTTI.FI',
  description:
    'Search all candidates by name, party, or constituency. AI-powered election grilling at Vaalitentti.fi.',
};

export default async function SearchPage() {
  const searchIndex = await getSearchIndexData();

  return <SearchPageClient searchIndex={searchIndex} />;
}
