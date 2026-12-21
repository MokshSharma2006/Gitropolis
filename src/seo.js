// The city page can be opened directly or reached via pushState from the homepage.
export const cityMeta = {
  title: 'Your GitHub Contribution Tower and Activity | Gitropolis',
  description:
    'Explore a year of GitHub activity as a 3D tower. Review weekly contributions, compare developer profiles and save a shareable skyline.',
  keywords:
    'Gitropolis, GitHub tower, GitHub contributions 3D city, GitHub contribution graph, WebGL city, GitHub profile comparison, GitHub activity heatmap, developer skyline',
  robots: 'noindex, follow',
};

export function showCityMetadata(names) {
  document.title = names.join(' × ') + ' · Gitropolis';
  const canonical = document.querySelector('link[rel="canonical"]');
  const url = new URL('/city/', canonical.href).href;
  if (canonical.href === url) return;
  canonical.href = url;
  for (const link of document.querySelectorAll('link[hreflang]')) link.href = url;
  for (const key of ['description', 'keywords', 'robots']) {
    document.querySelector('meta[name="' + key + '"]').content = cityMeta[key];
  }
  document.querySelector('meta[property="og:url"]').content = url;
  for (const key of ['title', 'description']) {
    document.querySelector('meta[property="og:' + key + '"]').content = cityMeta[key];
    document.querySelector('meta[name="twitter:' + key + '"]').content = cityMeta[key];
  }
  document.querySelector('#page-schema').textContent = JSON.stringify(citySchema(url));
}

export function citySchema(url) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: cityMeta.title,
    description: cityMeta.description,
    url,
    inLanguage: 'en',
    isPartOf: { '@id': url.replace(/city\/$/, '#website') },
  };
}
