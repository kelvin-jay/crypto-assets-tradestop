import footerContent from '../../content/footer-pages.json';

export const footerSections = footerContent.footerSections || [];
export const footerPageContent = footerContent.footerPageContent || {};
export const footerSlugs = Object.keys(footerPageContent);

export const footerLinks = footerSections.flatMap((section) =>
  section.links.map((link) => ({ ...link, section: section.title }))
);

export const getFooterPageBySlug = (slug) => footerPageContent[slug] || null;
export const getFooterLinkBySlug = (slug) => footerLinks.find((link) => link.slug === slug) || null;

export const searchFooterContent = (query) => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return footerLinks;
  }

  return footerLinks.filter((link) => {
    const page = footerPageContent[link.slug];
    const haystack = [
      link.label,
      link.section,
      page?.title || '',
      page?.subtitle || '',
      page?.intro || '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalized);
  });
};
