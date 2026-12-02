import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SessionState } from '@rgaaudit/core/analyzer/analyzer';
import type { CollectedData } from '@rgaaudit/core/analyzer/data-collector';
import { collectFrames, collectImages, collectMedia, collectSpecializedContent } from '@rgaaudit/core/analyzer/data-collector';
import { buildReportFromSession, toPublicReportData } from '../report.service';

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

function sessionWith(data: CollectedData): SessionState {
  const url = 'https://example.com/audit?token=secret';
  return {
    sessionId: 'candidate-proof-session', startedAt: '2026-12-02T00:00:00Z',
    totalPages: 1, completedPages: [url], pendingPages: [],
    results: { [url]: {
      url, auditedAt: '2026-12-02T00:00:00Z',
      axeResults: { violations: [], passes: [], incomplete: [] }, collectedData: data,
      heuristicResults: [], error: null,
    } },
  };
}

describe('annex candidate evidence → mapping → review', () => {
  it.each([
    ['images/us-51-images-candidates.html', ['1.4', '1.5', '1.6', '1.7', '1.8'], 'images'],
    ['frames/with-title.html', ['2.2'], 'frames'],
    ['media/us-49-media-with-tracks.html', ['4.1', '4.3', '4.13'], 'media'],
    ['documents/us-52-documents-candidates.html', ['13.3', '13.4'], 'specialized'],
  ])('links actual collector evidence from %s without deciding conformance', async (fixture, ids, source) => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(resolve(import.meta.dirname, '../../../../e2e/fixtures/test-sites', fixture)).href);
      const images = await collectImages(page);
      const media = await collectMedia(page);
      const collected: CollectedData = {
        images, media, frames: await collectFrames(page),
        specializedContent: await collectSpecializedContent(page, media, images),
        links: [], headings: { documentTitle: '', headings: [], flags: [] },
      };
      const result = buildReportFromSession(sessionWith(collected));
      for (const id of ids) {
        const mapped = result.mappedPages[0]!.criteria.find((item) => item.rgaaId === id)!;
        const criterion = result.review.pages[0]!.criteria.find((item) => item.rgaaId === id)!;
        expect(mapped.status).toBe('manual');
        expect(criterion.machineStatus).toBe('needs_review');
        expect(criterion.humanStatus).toBe('not_tested');
        expect(criterion.proofStatus).toBe('linked');
        expect(criterion.evidence.length).toBeGreaterThan(0);
        expect(criterion.evidence[0]).toMatchObject({ kind: 'candidate', source, elementIndex: 0 });
        expect(criterion.evidence[0]!.proof!.length).toBeGreaterThan(0);
        expect(criterion.evidence[0]!.limits!.length).toBeGreaterThan(0);
        expect(criterion.elements).toContainEqual(expect.objectContaining({ selector: criterion.evidence[0]!.selector, elementIndex: 0 }));
      }
      const publicResult = toPublicReportData(result, 'candidate-proof-session');
      expect(JSON.stringify(publicResult.review)).not.toContain('secret');
      const proofIds = publicResult.review.pages.flatMap((entry) => entry.criteria.flatMap((criterion) => criterion.evidence.map((proof) => proof.proofId)));
      expect(new Set(proofIds).size).toBe(proofIds.length);
    } finally { await page.close(); }
  });

  it('redacts every new evidence field, preserves decisions, and retains IDs after proof changes', () => {
    const url = 'https://example.com/audit?token=secret';
    const collected: CollectedData = {
      images: [], frames: [{
        selector: 'iframe[src="https://example.com/frame?token=secret"]', tagName: 'iframe',
        src: url, titleAttribute: 'Frame', titleStatus: 'present', flags: [], elementIndex: 3,
        titleEvidence: { criterionId: '2.2', state: 'to_review', proof: [url, '/annex?token=secret'], limits: [url, 'href=guide.docx?token=secret'], humanChecks: [url, './checks?token=secret'] },
      }], links: [], headings: { documentTitle: '', headings: [], flags: [] },
    };
    const state = { schemaVersion: 1 as const, imageDecisions: [], sessionId: 'candidate-proof-session', updatedAt: '2026-12-02T00:00:00Z', decisions: [{ pageUrl: url, criterionId: '2.2', status: 'compliant' as const, comment: 'Vérifié', reviewedAt: null }] };
    const first = toPublicReportData(buildReportFromSession(sessionWith(collected), state), state.sessionId);
    const criterion = first.review.pages[0]!.criteria.find((item) => item.rgaaId === '2.2')!;
    expect(criterion).toMatchObject({ humanStatus: 'compliant', machineStatus: 'needs_review', comment: 'Vérifié' });
    expect(JSON.stringify(criterion)).not.toContain('secret');
    collected.frames![0]!.titleEvidence!.proof = ['Nouveau relevé'];
    const second = toPublicReportData(buildReportFromSession(sessionWith(collected)), state.sessionId);
    expect(second.review.pages[0]!.criteria.find((item) => item.rgaaId === '2.2')!.evidence[0]!.proofId).toBe(criterion.evidence[0]!.proofId);
  });
});
