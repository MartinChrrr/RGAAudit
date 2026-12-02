import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { SSEManager } from '../sse/progress';

// ---------------------------------------------------------------------------
// Mocks (vi.hoisted ensures availability before vi.mock factories run)
// ---------------------------------------------------------------------------

const {
  mockParseSitemap,
  mockAuditPages,
  mockMapPageResults,
  mockAggregateResults,
  mockSummarizeCoverage,
  mockBuildReport,
  mockReadFile,
  mockRenderReportHtml,
  mockGeneratePDF,
  mockGetPdfPathIfExists,
  mockCreatePdfCacheVersion,
} = vi.hoisted(() => ({
  mockParseSitemap: vi.fn(),
  mockAuditPages: vi.fn(),
  mockMapPageResults: vi.fn(),
  mockAggregateResults: vi.fn(),
  mockSummarizeCoverage: vi.fn(),
  mockBuildReport: vi.fn(),
  mockReadFile: vi.fn(),
  mockRenderReportHtml: vi.fn(),
  mockGeneratePDF: vi.fn(),
  mockGetPdfPathIfExists: vi.fn(),
  mockCreatePdfCacheVersion: vi.fn(),
}));

vi.mock('@rgaaudit/core/crawler/sitemap.parser', () => ({
  parseSitemap: mockParseSitemap,
}));

vi.mock('@rgaaudit/core/analyzer/analyzer', () => ({
  auditPages: mockAuditPages,
  SESSION_SCHEMA_VERSION: 1,
}));

vi.mock('@rgaaudit/core/mapping/mapper', () => ({
  mapPageResults: mockMapPageResults,
  aggregateResults: mockAggregateResults,
  summarizeCoverage: mockSummarizeCoverage,
  buildReport: mockBuildReport,
}));

vi.mock('@rgaaudit/core/report/html.renderer', () => ({
  renderReportHtml: mockRenderReportHtml,
}));

vi.mock('@rgaaudit/core/report/pdf.generator', () => ({
  generatePDF: mockGeneratePDF,
  getPdfPathIfExists: mockGetPdfPathIfExists,
  createPdfCacheVersion: mockCreatePdfCacheVersion,
}));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, readFile: mockReadFile };
});

import { app } from '../index';

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();
  mockCreatePdfCacheVersion.mockReturnValue('evidence-review-v3-test');
  mockSummarizeCoverage.mockReturnValue({
    total: 0,
    integrated: 0,
    machineSignal: 0,
    humanReview: 0,
    full: 0,
    partial: 0,
    manualShell: 0,
  });
});

// ---------------------------------------------------------------------------
// SSEManager — unit tests (RÈGLE 9)
// ---------------------------------------------------------------------------

describe('SSEManager', () => {
  it('ajoute et supprime des clients', () => {
    const manager = new SSEManager();
    const mockRes = {
      writeHead: vi.fn(),
      flushHeaders: vi.fn(),
      write: vi.fn(),
      on: vi.fn(),
    };

    manager.addClient('test-id', mockRes as any);
    expect(manager.hasClient('test-id')).toBe(true);
    expect(manager.size).toBe(1);

    manager.removeClient('test-id');
    expect(manager.hasClient('test-id')).toBe(false);
    expect(manager.size).toBe(0);
  });

  it('configure les headers SSE sur addClient', () => {
    const manager = new SSEManager();
    const mockRes = {
      writeHead: vi.fn(),
      flushHeaders: vi.fn(),
      write: vi.fn(),
      on: vi.fn(),
    };

    manager.addClient('c1', mockRes as any);

    expect(mockRes.writeHead).toHaveBeenCalledWith(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    expect(mockRes.flushHeaders).toHaveBeenCalled();
  });

  it('envoie un event SSE au format correct', () => {
    const manager = new SSEManager();
    const mockRes = {
      writeHead: vi.fn(),
      flushHeaders: vi.fn(),
      write: vi.fn(),
      on: vi.fn(),
    };

    manager.addClient('c1', mockRes as any);
    manager.send('c1', 'page_complete', { url: 'https://example.com' });

    expect(mockRes.write).toHaveBeenCalledWith(
      'event: page_complete\ndata: {"url":"https://example.com"}\n\n',
    );
  });
});

// ---------------------------------------------------------------------------
// POST /api/crawl
// ---------------------------------------------------------------------------

describe('POST /api/crawl', () => {
  it('retourne { urls, count, source }', async () => {
    mockParseSitemap.mockResolvedValue({
      urls: ['https://example.com/', 'https://example.com/about'],
      count: 2,
      source: 'sitemap',
    });

    const res = await request(app)
      .post('/api/crawl')
      .send({ url: 'https://example.com' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      urls: ['https://example.com/', 'https://example.com/about'],
      count: 2,
      source: 'sitemap',
    });
  });

  it('retourne 400 si URL invalide', async () => {
    const res = await request(app)
      .post('/api/crawl')
      .send({ url: 'not-a-url' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// POST /api/audit/start
// ---------------------------------------------------------------------------

describe('POST /api/audit/start', () => {
  it('retourne { sessionId } immédiatement (non-bloquant)', async () => {
    mockAuditPages.mockReturnValue(
      (async function* () {
        // Empty generator — simulates in-progress audit
      })(),
    );

    const res = await request(app)
      .post('/api/audit/start')
      .send({ urls: ['https://example.com'] });

    expect(res.status).toBe(202);
    expect(res.body.sessionId).toBeDefined();
    expect(typeof res.body.sessionId).toBe('string');
    expect(res.body.sessionId.length).toBeGreaterThan(0);
  });

  it('retourne 400 si urls est vide', async () => {
    const res = await request(app)
      .post('/api/audit/start')
      .send({ urls: [] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('retourne 400 si urls dépasse 50', async () => {
    const urls = Array.from({ length: 51 }, (_, i) => `https://example.com/page${i}`);

    const res = await request(app)
      .post('/api/audit/start')
      .send({ urls });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('passe disableRules quand disableContrasts est vrai', async () => {
    mockAuditPages.mockReturnValue(
      (async function* () {
        // Empty generator
      })(),
    );

    const res = await request(app)
      .post('/api/audit/start')
      .send({
        urls: ['https://example.com'],
        options: { disableContrasts: true },
      });

    expect(res.status).toBe(202);
    expect(mockAuditPages).toHaveBeenCalledWith(
      ['https://example.com'],
      expect.objectContaining({
        disableRules: ['color-contrast', 'color-contrast-enhanced'],
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// GET /api/audit/progress/:sessionId — SSE headers
// ---------------------------------------------------------------------------

describe('GET /api/audit/progress/:sessionId', () => {
  it('retourne les headers SSE corrects', async () => {
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;

    try {
      const headers = await new Promise<http.IncomingHttpHeaders>(
        (resolve, reject) => {
          const req = http.get(
            `http://localhost:${port}/api/audit/progress/sse-header-test`,
            (res) => {
              resolve(res.headers);
              res.destroy();
            },
          );
          req.on('error', reject);
        },
      );

      expect(headers['content-type']).toContain('text/event-stream');
      expect(headers['cache-control']).toContain('no-cache');
    } finally {
      server.close();
    }
  });
});

// ---------------------------------------------------------------------------
// GET /api/report/:sessionId/html
// ---------------------------------------------------------------------------

describe('GET /api/report/:sessionId/html', () => {
  it('retourne du HTML valide', async () => {
    const mockSession = {
      sessionId: 'html-test-session',
      startedAt: '2026-03-01T00:00:00Z',
      totalPages: 1,
      completedPages: ['https://example.com'],
      pendingPages: [],
      results: {
        'https://example.com': {
          url: 'https://example.com',
          auditedAt: '2026-03-01T00:00:01Z',
          axeResults: { violations: [], passes: [], incomplete: [] },
          collectedData: {
            images: [],
            links: [],
            headings: { documentTitle: 'Test', headings: [], flags: [] },
          },
          error: null,
        },
      },
    };

    mockReadFile.mockResolvedValue(JSON.stringify(mockSession));

    mockMapPageResults.mockReturnValue({
      url: 'https://example.com',
      criteria: [
        {
          rgaaId: '1.1',
          title: 'Images',
          theme: 'Images',
          coverage: 'full',
          humanLevel: 'H1',
          implementationLot: 0,
          status: 'pass',
          violations: [],
          incompletes: [],
          elements: [],
          heuristicFindings: [],
          notes: '',
          manualChecks: [],
        },
      ],
    });

    mockAggregateResults.mockReturnValue({
      totalCriteria: 1,
      violations: 0,
      passes: 1,
      manual: 0,
      criteria: [
        {
          rgaaId: '1.1',
          title: 'Images',
          status: 'pass',
          pagesViolating: [],
          pagesPass: ['https://example.com'],
        },
      ],
      topIssues: [],
    });

    mockBuildReport.mockReturnValue({
      metadata: {
        url: 'https://example.com',
        date: '2026-03-01',
        pagesAudited: 1,
        coveredThemes: ['Images'],
        totalRgaaCriteria: 106,
        coveredCriteria: 1,
      },
      limitBanner: 'Cet audit couvre 1 critères sur 106.',
      summary: {
        totalCriteria: 1,
        violations: 0,
        passes: 1,
        manual: 0,
        criteria: [{ rgaaId: '1.1', title: 'Images', status: 'pass' }],
      },
      uncoveredThemes: [
        { name: 'Tableaux', manualChecklist: ['Vérifier les tableaux de données'] },
      ],
    });

    mockRenderReportHtml.mockReturnValue(
      '<!DOCTYPE html><html lang="fr"><body><h1>Rapport</h1><p>Tableaux</p></body></html>',
    );

    const res = await request(app).get('/api/report/html-test-session/html');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('<!DOCTYPE html>');
    expect(res.text).toContain('<html lang="fr">');
    expect(res.text).toContain('Rapport');
    expect(res.text).toContain('Tableaux');
  });

  it('retourne 404 si session introuvable', async () => {
    mockReadFile.mockRejectedValue(new Error('ENOENT'));

    const res = await request(app).get('/api/report/inexistant/html');

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// GET /api/report/:sessionId/pdf
// ---------------------------------------------------------------------------

describe('GET /api/report/:sessionId/pdf', () => {
  const mockSession = {
    sessionId: 'pdf-test-session',
    startedAt: '2026-03-01T00:00:00Z',
    totalPages: 1,
    completedPages: ['https://example.com'],
    pendingPages: [],
    results: {
      'https://example.com': {
        url: 'https://example.com',
        auditedAt: '2026-03-01T00:00:01Z',
        axeResults: { violations: [], passes: [], incomplete: [] },
        collectedData: {
          images: [],
          links: [],
          headings: { documentTitle: 'Test', headings: [], flags: [] },
        },
        error: null,
      },
    },
  };

  it('retourne un PDF avec les bons headers', async () => {
    mockReadFile.mockImplementation((path: string) => {
      if (typeof path === 'string' && path.endsWith('.pdf')) {
        return Promise.resolve(Buffer.from('%PDF-1.4 content'));
      }
      return Promise.resolve(JSON.stringify(mockSession));
    });

    mockGetPdfPathIfExists.mockResolvedValue(null);

    mockMapPageResults.mockReturnValue({
      url: 'https://example.com',
      criteria: [],
    });

    mockAggregateResults.mockReturnValue({
      totalCriteria: 0,
      violations: 0,
      passes: 0,
      manual: 0,
      criteria: [],
      topIssues: [],
    });

    mockBuildReport.mockReturnValue({
      metadata: {
        url: 'https://example.com',
        date: '2026-03-01',
        pagesAudited: 1,
        coveredThemes: [],
        totalRgaaCriteria: 106,
        coveredCriteria: 0,
      },
      limitBanner: 'Test',
      summary: { totalCriteria: 0, violations: 0, passes: 0, manual: 0, criteria: [] },
      uncoveredThemes: [],
    });

    mockGeneratePDF.mockResolvedValue({ filePath: '/tmp/test-rapport.pdf' });

    const res = await request(app).get('/api/report/pdf-test-session/pdf');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain('rapport-rgaa-pdf-test-session.pdf');
    expect(mockCreatePdfCacheVersion).toHaveBeenCalledWith(
      expect.objectContaining({ report: expect.any(Object), allCollected: expect.any(Array) }),
      'evidence-review-v3',
    );
    expect(mockGeneratePDF).toHaveBeenCalledWith(expect.objectContaining({ cacheVersion: 'evidence-review-v3-test' }));
  });

  it('retourne 404 si session introuvable', async () => {
    mockReadFile.mockRejectedValue(new Error('ENOENT'));

    const res = await request(app).get('/api/report/inexistant/pdf');

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });

  it('retourne le PDF existant sans le régénérer', async () => {
    mockReadFile.mockImplementation((path: string) => {
      if (typeof path === 'string' && path.endsWith('.pdf')) {
        return Promise.resolve(Buffer.from('%PDF-1.4 cached'));
      }
      return Promise.resolve(JSON.stringify(mockSession));
    });

    mockGetPdfPathIfExists.mockResolvedValue('/tmp/existing-rapport.pdf');

    const res = await request(app).get('/api/report/pdf-test-session/pdf');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(mockGeneratePDF).not.toHaveBeenCalled();
  });
});

describe('exports de la revue publique', () => {
  it.each(['html', 'pdf'])('transmet les preuves candidates, décisions et historique expurgés au rendu %s', async (format) => {
    const pageUrl = 'https://example.com/report?token=EXPORTSECRET';
    const comment = `Vérifié sur ${pageUrl}`;
    const decision = { pageUrl, criterionId: '1.4', status: 'non_compliant', comment, reviewedAt: '2026-03-01T10:00:00Z' };
    const reviewState = {
      schemaVersion: 1,
      sessionId: 'review-export-session',
      updatedAt: decision.reviewedAt,
      decisions: [decision],
      decisionHistory: [{ ...decision, status: 'not_tested' }],
      imageDecisions: [],
    };
    const session = {
      sessionId: reviewState.sessionId,
      startedAt: '2026-03-01T00:00:00Z',
      completedPages: [pageUrl], pendingPages: [], totalPages: 1,
      results: {
        [pageUrl]: {
          url: pageUrl, auditedAt: '2026-03-01T00:00:01Z', error: null,
          axeResults: { violations: [], passes: [], incomplete: [] },
          collectedData: { images: [], links: [], headings: { documentTitle: '', headings: [], flags: [] } },
        },
      },
    };
    mockReadFile.mockImplementation((path: string) => {
      if (path.endsWith('.pdf')) return Promise.resolve(Buffer.from('%PDF-1.4 reviewed'));
      return Promise.resolve(JSON.stringify(path.endsWith('review-review-export-session.json') ? reviewState : session));
    });
    mockMapPageResults.mockReturnValue({
      url: pageUrl,
      criteria: [{
        rgaaId: '1.4', title: 'Images spécialisées', theme: 'Images', coverage: 'manual_shell',
        humanLevel: 'H3', implementationLot: 3, status: 'manual',
        violations: [], incompletes: [], elements: [], heuristicFindings: [], notes: '', manualChecks: [],
        candidateEvidence: [{
          source: 'images', selector: '#captcha', elementIndex: 0, state: 'observed',
          proof: [`Signal sur ${pageUrl}`], limits: ['Pertinence non évaluée'], humanChecks: ['Vérifier l’alternative'],
        }],
      }],
    });
    const summary = { totalCriteria: 1, violations: 0, passes: 0, manual: 1, criteria: [], topIssues: [] };
    mockAggregateResults.mockReturnValue(summary);
    mockBuildReport.mockReturnValue({
      metadata: { url: pageUrl, date: session.startedAt, pagesAudited: 1, coveredThemes: ['Images'], totalRgaaCriteria: 106, coveredCriteria: 1 },
      limitBanner: 'Revue humaine requise', summary, uncoveredThemes: [],
    });
    mockRenderReportHtml.mockReturnValue('<!DOCTYPE html><html lang="fr"><body>Revue</body></html>');
    mockGetPdfPathIfExists.mockResolvedValue(null);
    mockGeneratePDF.mockResolvedValue({ filePath: '/tmp/review-export.pdf' });

    const res = await request(app).get(`/api/report/review-export-session/${format}`);

    expect(res.status).toBe(200);
    const input = format === 'html'
      ? mockRenderReportHtml.mock.calls[0][0]
      : mockGeneratePDF.mock.calls[0][0].reportData;
    expect(input.review.pages[0]).toMatchObject({
      url: 'https://example.com/report', pageId: expect.any(String),
      criteria: [{
        rgaaId: '1.4', machineStatus: 'needs_review', humanStatus: 'non_compliant',
        comment: 'Vérifié sur https://example.com/report', proofStatus: 'linked',
        evidence: [expect.objectContaining({
          kind: 'candidate', source: 'images', selector: '#captcha', state: 'observed',
          proof: ['Signal sur https://example.com/report'], limits: ['Pertinence non évaluée'],
          humanChecks: ['Vérifier l’alternative'],
        })],
      }],
    });
    expect(input.review.decisionHistory[0]).toMatchObject({
      pageUrl: 'https://example.com/report', status: 'not_tested',
      comment: 'Vérifié sur https://example.com/report',
    });
    expect(JSON.stringify(input.review)).not.toContain('EXPORTSECRET');
    if (format === 'pdf') {
      expect(mockCreatePdfCacheVersion).toHaveBeenCalledWith(input, 'evidence-review-v3');
    }
  });
});
