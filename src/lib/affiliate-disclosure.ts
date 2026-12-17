/** True when a content entry's body contains an affiliate link, so its page must show the disclosure. */
export const needsAffiliateDisclosure = (body: string | undefined, data?: { affiliate?: unknown; sponsored?: unknown }) =>
  Boolean(data?.affiliate) || /<AffiliateLink\b|\]\(\/go\/|href=["']\/go\//.test(body ?? '');
