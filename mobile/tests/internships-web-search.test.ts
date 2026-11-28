import { describe, expect, it } from 'vitest';
import { cleanQuery, JOB_SITES, jobSearchUrl, searchQuery } from '../src/features/internships/web-search';

describe('outbound job-site search links', () => {
  it('searches the typed text, else the dream job, and adds the intern word once', () => {
    expect(searchQuery('  UX  дизайнер ', 'Графичен дизайнер', 'job', 'bg')).toBe('UX дизайнер');
    expect(searchQuery('', 'Графичен дизайнер', 'job', 'bg')).toBe('Графичен дизайнер');
    expect(searchQuery('', 'Графичен дизайнер', 'internship', 'bg')).toBe('Графичен дизайнер стажант');
    expect(searchQuery('', 'Graphic designer', 'internship', 'en')).toBe('Graphic designer internship');
    // already says it: don't repeat
    expect(searchQuery('стажант маркетинг', 'x', 'internship', 'bg')).toBe('стажант маркетинг');
    expect(searchQuery('Marketing internship', '', 'internship', 'en')).toBe('Marketing internship');
    expect(searchQuery(null, undefined, 'internship', 'bg')).toBe('');
  });

  it('cleans the text: one space, no control characters, at most 80 characters', () => {
    expect(cleanQuery('a\u0000b\n\tc   d')).toBe('a b c d');
    expect(cleanQuery('x'.repeat(200))).toHaveLength(80);
    expect(cleanQuery(undefined)).toBe('');
  });

  it('builds each site\'s search link with the query encoded', () => {
    const q = 'Графичен дизайнер & Figma?';
    const e = encodeURIComponent(q);
    expect(jobSearchUrl('linkedin', q)).toBe(`https://www.linkedin.com/jobs/search/?keywords=${e}&location=Bulgaria`);
    expect(jobSearchUrl('zaplata', q)).toBe(`https://www.zaplata.bg/search/?q=${e}&go=`);
    expect(jobSearchUrl('jobsbg', q)).toBe(`https://www.jobs.bg/front_job_search.php?keywords%5B%5D=${e}`);
  });

  it('opens the sites\' own pages when there is nothing to search, and never leaves their domains', () => {
    expect(jobSearchUrl('linkedin', '')).toBe('https://www.linkedin.com/jobs/search/?location=Bulgaria');
    expect(jobSearchUrl('jobsbg', '  ')).toBe('https://www.jobs.bg/');
    expect(jobSearchUrl('zaplata', '')).toBe('https://www.zaplata.bg/');
    const hosts = { linkedin: 'www.linkedin.com', jobsbg: 'www.jobs.bg', zaplata: 'www.zaplata.bg' };
    for (const site of JOB_SITES) {
      for (const q of ['', 'react', '"><script>', 'https://evil.example/x', '../../etc', '%0d%0a']) {
        const url = new URL(jobSearchUrl(site, q));
        expect(url.protocol).toBe('https:');
        expect(url.hostname).toBe(hosts[site]);
        expect(url.username + url.password).toBe('');
      }
    }
  });
});
