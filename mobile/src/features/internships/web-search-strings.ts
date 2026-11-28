export const strings = {
  bg: {
    title: 'Търси и в други сайтове',
    titleFor: (query: string) => `Търси „${query}“ и в други сайтове`,
    open: (site: string, query: string) => (query ? `Отвори ${site} с търсене „${query}“` : `Отвори ${site}`),
  },
  en: {
    title: 'Also search other sites',
    titleFor: (query: string) => `Search “${query}” on other sites`,
    open: (site: string, query: string) => (query ? `Open ${site} with the search “${query}”` : `Open ${site}`),
  },
};
