import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Report, AggregatedCriterion } from '../mapping/mapper';
import type { JourneyReportAnnex } from '../journey/journey';
import type { AuditDecision, HumanStatus } from '../domain/review';
import type {
  CollectedData,
  FrameData,
  ImageData,
  FormDataItem,
  MediaData,
  HiddenContentObservation,
  NavigationSystemData,
  PresentationCueObservation,
  PresentationSnapshot,
  SpecializedContentData,
  StructureTableData,
  StructureData,
} from '../analyzer/data-collector';
import { runReportExtractor, type ReportExtractor } from './extractors';

const __dirname = dirname(fileURLToPath(import.meta.url));

type NestedRecord = { [key: string]: string | NestedRecord };

let cachedLocale: NestedRecord | null = null;

function loadLocale(): NestedRecord {
  if (cachedLocale) return cachedLocale;
  const localePath = resolve(__dirname, '../locales/fr.json');
  cachedLocale = JSON.parse(readFileSync(localePath, 'utf-8')) as NestedRecord;
  return cachedLocale;
}

function t(key: string, params?: Record<string, string | number>): string {
  const locale = loadLocale();
  const parts = key.split('.');
  let value: string | NestedRecord | undefined = locale;
  for (const part of parts) {
    if (typeof value !== 'object' || value === null) return key;
    value = (value as NestedRecord)[part];
  }
  if (typeof value !== 'string') return key;
  if (!params) return value;
  return Object.entries(params).reduce(
    (acc, [k, v]) => acc.replace(`{${k}}`, String(v)),
    value,
  );
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function pageLabel(url: string, pageId?: string): string {
  return pageId ? `${url} (identifiant de page ${pageId.slice(-8)})` : url;
}

function serializeForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface ContrastViolationItem {
  pageUrl: string;
  pageId?: string;
  rgaaId: string;
  selector: string;
  contrastRatio: string;
  expectedContrastRatio: string;
  fgColor: string;
  bgColor: string;
}

/** Public review snapshot shared by HTML and PDF, without depending on the API layer. */
export interface ReportReview {
  pages: Array<{
    url: string;
    pageId?: string;
    criteria: Array<{
      rgaaId: string;
      title: string;
      humanStatus: HumanStatus;
      comment: string;
      reviewedAt: string | null;
      evidence: Array<{
        proofId: string;
        kind: string;
        selector: string;
        html: string;
        context?: string;
        description: string;
        source?: string;
        state?: string;
        elementIndex?: number;
        proof?: string[];
        limits?: string[];
        humanChecks?: string[];
      }>;
    }>;
  }>;
  decisionHistory?: Array<AuditDecision & { pageId?: string }>;
}

export interface RenderOptions {
  report: Report;
  allCollected?: Array<{ url: string; pageId?: string; collectedData: CollectedData | null }>;
  contrastViolations?: ContrastViolationItem[];
  journeyAnnex?: JourneyReportAnnex;
  review?: ReportReview;
}

type CollectedPage = { url: string; pageId?: string; collectedData: CollectedData | null };
type FrameAnnexItem = { url: string; pageId?: string; frame: FrameData };
type ImageAnnexItem = { url: string; pageId?: string; image: ImageData };
type FormAnnexItem = { url: string; pageId?: string; form: FormDataItem };
type MediaAnnexItem = { url: string; pageId?: string; item: MediaData };
type PresentationAnnexItem = { url: string; pageId?: string; snapshot: PresentationSnapshot; hiddenContent: HiddenContentObservation[] };
type PresentationCueAnnexItem = { url: string; pageId?: string; cue: PresentationCueObservation };
type NavigationAnnexItem = { url: string; pageId?: string; system: NavigationSystemData };
type SpecializedAnnexItem = { url: string; pageId?: string; item: SpecializedContentData };
type TableAnnexItem = { url: string; pageId?: string; table: StructureTableData };
type StructureAnnexItem = { url: string; pageId?: string; structure: StructureData };
type ComparisonItem = NonNullable<Report['comparisons']>[number];

const IMAGE_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], ImageAnnexItem> = {
  id: 'annex-images',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.images ?? []).map((image) => ({ url, pageId, image }))
  )),
};

const FRAME_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], FrameAnnexItem> = {
  id: 'annex-frames',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.frames ?? []).map((frame) => ({ url, pageId, frame }))
  )),
};

const FORM_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], FormAnnexItem> = {
  id: 'annex-forms',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.forms ?? []).map((form) => ({ url, pageId, form }))
  )),
};

const MEDIA_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], MediaAnnexItem> = {
  id: 'annex-media',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.media ?? []).map((item) => ({ url, pageId, item }))
  )),
};

const TABLE_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], TableAnnexItem> = {
  id: 'annex-tables',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.structure?.tables ?? []).map((table) => ({ url, pageId, table }))
  )),
};

const STRUCTURE_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], StructureAnnexItem> = {
  id: 'annex-structure',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    collectedData?.structure ? [{ url, pageId, structure: collectedData.structure }] : []
  )),
};

const SPECIALIZED_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], SpecializedAnnexItem> = {
  id: 'annex-specialized-content',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.specializedContent ?? []).map((item) => ({ url, pageId, item }))
  )),
};

const PRESENTATION_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], PresentationAnnexItem> = {
  id: 'annex-presentation',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.presentation?.snapshots ?? []).map((snapshot) => ({
      url,
      pageId,
      snapshot,
      hiddenContent: snapshot.scenario === 'baseline' ? (collectedData?.presentation?.hiddenContent ?? []) : [],
    }))
  )),
};

const PRESENTATION_CUE_EXTRACTOR: ReportExtractor<CollectedPage[], PresentationCueAnnexItem> = {
  id: 'annex-presentation-cues',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.presentation?.perceptualCues ?? []).map((cue) => ({ url, pageId, cue }))
  )),
};

const NAVIGATION_ANNEX_EXTRACTOR: ReportExtractor<CollectedPage[], NavigationAnnexItem> = {
  id: 'annex-navigation',
  version: 1,
  maxItems: 2_000,
  extract: (pages) => pages.flatMap(({ url, pageId, collectedData }) => (
    (collectedData?.navigation?.systems ?? []).map((system) => ({ url, pageId, system }))
  )),
};

const COMPARISON_EXTRACTOR: ReportExtractor<ComparisonItem[], ComparisonItem> = {
  id: 'annex-comparisons',
  version: 1,
  maxItems: 2_000,
  extract: (comparisons) => comparisons,
};

export function renderReportHtml({ report, allCollected, contrastViolations, journeyAnnex, review }: RenderOptions): string {
  const { metadata, limitBanner, summary, uncoveredThemes } = report;
  const coverage = report.coverage ?? summary.coverage;

  const statusLabel = (status: string): string => t(`status.${status}`);
  const statusClass = (status: string): string => {
    switch (status) {
      case 'violation': return 'bg-red-100 text-red-800';
      case 'pass': return 'bg-green-100 text-green-800';
      case 'manual': return 'bg-amber-100 text-amber-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const coverageLabel = (value: string): string => t(`coverage.${value}`);
  const coverageClass = (value: string): string => {
    switch (value) {
      case 'full': return 'bg-blue-100 text-blue-800';
      case 'partial': return 'bg-amber-100 text-amber-800';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const byTheme = new Map<string, AggregatedCriterion[]>();
  for (const c of summary.criteria) {
    const themeId = c.rgaaId.split('.')[0];
    if (!byTheme.has(themeId)) byTheme.set(themeId, []);
    byTheme.get(themeId)!.push(c);
  }

  const criteriaSection = Array.from(byTheme.entries())
    .map(([themeId, criteria]) => {
      const rows = criteria
        .map((c) => `
          <tr>
            <td class="px-3 py-2 font-mono text-xs text-gray-500">${escapeHtml(c.rgaaId)}</td>
            <td class="px-3 py-2 text-sm text-gray-700">
              <div>${escapeHtml(c.title)}</div>
              ${(c.manualChecks ?? []).length > 0 ? `<div class="mt-1 text-xs text-amber-800"><strong>${escapeHtml(t('report.manualCheckLabel'))} :</strong> ${escapeHtml((c.manualChecks ?? []).join(' '))}</div>` : ''}
            </td>
            <td class="px-3 py-2">
              <span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${coverageClass(c.coverage)}">
                ${escapeHtml(coverageLabel(c.coverage))}
              </span>
            </td>
            <td class="px-3 py-2">
              <span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass(c.status)}">
                ${escapeHtml(statusLabel(c.status))}
              </span>
            </td>
            <td class="px-3 py-2 text-xs text-gray-500">
              ${(c.pagesViolating ?? []).length > 0 ? escapeHtml(t('report.topIssuePages', { count: c.pagesViolating.length })) : ''}
            </td>
          </tr>`)
        .join('');

      return `
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mb-4">
          <div class="px-4 py-3 bg-gray-50 border-b border-gray-200">
            <h3 class="text-sm font-semibold text-gray-800">${escapeHtml(t(`themes.${themeId}`))}</h3>
          </div>
          <table class="w-full text-sm text-left">
            <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
              <tr>
                <th class="px-3 py-2">${escapeHtml(t('report.htmlColId'))}</th>
                <th class="px-3 py-2">${escapeHtml(t('report.htmlColCriterion'))}</th>
                <th class="px-3 py-2">${escapeHtml(t('report.htmlColCoverage'))}</th>
                <th class="px-3 py-2">${escapeHtml(t('report.htmlColStatus'))}</th>
                <th class="px-3 py-2">${escapeHtml(t('report.htmlColPages'))}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">${rows}</tbody>
          </table>
        </div>`;
    })
    .join('');

  const topIssuesSection = summary.topIssues.length > 0
    ? `<section class="mb-8">
        <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.topIssues'))}</h2>
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 divide-y divide-gray-100">
          ${summary.topIssues.map((issue) => `
            <div class="p-4 flex items-center justify-between">
              <div>
                <span class="font-mono text-sm text-gray-500 mr-2">${escapeHtml(issue.rgaaId)}</span>
                <span class="text-sm text-gray-800">${escapeHtml(issue.title)}</span>
              </div>
              <span class="text-xs text-gray-500">${escapeHtml(t('report.topIssuePages', { count: issue.pagesAffected }))}</span>
            </div>`).join('')}
        </div>
    </section>`
    : '';

  const coverageSection = coverage
    ? `<section class="mb-8" data-testid="coverage-summary">
        <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.coverageSection'))}</h2>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
            <p class="text-xs text-gray-500 mb-1">${escapeHtml(t('report.coverageIntegrated'))}</p>
            <p class="text-2xl font-bold text-gray-900">${coverage.integrated}</p>
            <p class="text-xs text-gray-500">${escapeHtml(t('report.coverageIntegratedHint', { total: coverage.total }))}</p>
          </div>
          <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
            <p class="text-xs text-gray-500 mb-1">${escapeHtml(t('report.coverageMachineSignal'))}</p>
            <p class="text-2xl font-bold text-blue-800">${coverage.machineSignal}</p>
            <p class="text-xs text-gray-500">${escapeHtml(t('report.coverageMachineSignalHint'))}</p>
          </div>
          <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
            <p class="text-xs text-gray-500 mb-1">${escapeHtml(t('report.coverageHumanReview'))}</p>
            <p class="text-2xl font-bold text-amber-800">${coverage.humanReview}</p>
            <p class="text-xs text-gray-500">${escapeHtml(t('report.coverageHumanReviewHint'))}</p>
          </div>
        </div>
      </section>`
    : '';

  const uncoveredSection = uncoveredThemes.length > 0
    ? `<section class="mb-8">
        <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.themesNotCovered'))}</h2>
        <div class="space-y-3">
          ${uncoveredThemes.map((theme) => `
            <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
              <h3 class="text-sm font-semibold text-gray-800 mb-2">${escapeHtml(theme.name)}</h3>
              <ul class="list-disc list-inside text-sm text-gray-600 space-y-1">
                ${theme.manualChecklist.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
              </ul>
            </div>`).join('')}
        </div>
      </section>`
    : '';

  const collectedPages = allCollected ?? [];
  const imagesSection = buildImagesSection(runReportExtractor(IMAGE_ANNEX_EXTRACTOR, collectedPages).items);
  const framesSection = buildFramesSection(runReportExtractor(FRAME_ANNEX_EXTRACTOR, collectedPages).items);
  const formsSection = buildFormsSection(runReportExtractor(FORM_ANNEX_EXTRACTOR, collectedPages).items);
  const mediaSection = buildMediaSection(runReportExtractor(MEDIA_ANNEX_EXTRACTOR, collectedPages).items);
  const tablesSection = buildTablesSection(runReportExtractor(TABLE_ANNEX_EXTRACTOR, collectedPages).items);
  const structureSection = buildStructureSection(runReportExtractor(STRUCTURE_ANNEX_EXTRACTOR, collectedPages).items);
  const presentationSection = buildPresentationSection(
    runReportExtractor(PRESENTATION_ANNEX_EXTRACTOR, collectedPages).items,
    runReportExtractor(PRESENTATION_CUE_EXTRACTOR, collectedPages).items,
  );
  const navigationSection = buildNavigationSection(runReportExtractor(NAVIGATION_ANNEX_EXTRACTOR, collectedPages).items);
  const specializedSection = buildSpecializedContentSection(runReportExtractor(SPECIALIZED_ANNEX_EXTRACTOR, collectedPages).items);
  const comparisonSection = buildComparisonSection(runReportExtractor(COMPARISON_EXTRACTOR, report.comparisons ?? []).items);
  const journeySection = buildJourneySection(journeyAnnex);

  const annexeDataJson = allCollected
    ? serializeForHtmlScript(allCollected)
    : '[]';

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(metadata.url)} — ${escapeHtml(t('report.title'))}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: #f9fafb; color: #111827; font-family: system-ui, sans-serif; line-height: 1.5; }
    main { max-width: 64rem; margin: 0 auto; padding: 2rem 1rem; }
    h1 { font-size: 1.5rem; margin: 0 0 .5rem; }
    h2 { font-size: 1.125rem; margin: 0 0 .75rem; }
    h3 { margin: 0; }
    section, .mb-8 { margin-bottom: 2rem; }
    .mb-6 { margin-bottom: 1.5rem; }
    .mb-4 { margin-bottom: 1rem; }
    .mb-3 { margin-bottom: .75rem; }
    .bg-white { background: white; }
    .bg-gray-50 { background: #f9fafb; }
    .bg-red-50, .bg-red-100 { background: #fee2e2; }
    .bg-green-100 { background: #dcfce7; }
    .bg-blue-100 { background: #dbeafe; }
    .bg-amber-50, .bg-amber-100 { background: #fef3c7; }
    .rounded-lg, .rounded-xl { border-radius: .75rem; }
    .rounded-full { border-radius: 9999px; }
    .border, .border-b, .border-t { border: 1px solid #e5e7eb; }
    .p-4 { padding: 1rem; }
    .py-8 { padding-top: 2rem; padding-bottom: 2rem; }
    .px-4 { padding-left: 1rem; padding-right: 1rem; }
    .px-3 { padding-left: .75rem; padding-right: .75rem; }
    .px-2\.5 { padding-left: .625rem; padding-right: .625rem; }
    .py-3 { padding-top: .75rem; padding-bottom: .75rem; }
    .py-2 { padding-top: .5rem; padding-bottom: .5rem; }
    .py-0\.5 { padding-top: .125rem; padding-bottom: .125rem; }
    .text-xs { font-size: .75rem; }
    .text-sm { font-size: .875rem; }
    .text-2xl { font-size: 1.5rem; }
    .font-bold { font-weight: 700; }
    .font-semibold { font-weight: 600; }
    .font-medium { font-weight: 500; }
    .font-mono { font-family: ui-monospace, monospace; }
    .text-red-700, .text-red-800 { color: #991b1b; }
    .text-green-700, .text-green-800 { color: #166534; }
    .text-blue-800 { color: #1e40af; }
    .text-amber-700, .text-amber-800, .text-amber-900 { color: #92400e; }
    .text-gray-400, .text-gray-500, .text-gray-600 { color: #4b5563; }
    .contrast-result { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-width: 10rem; margin-bottom: .25rem; }
    .contrast-badge { border-radius: 9999px; background: #fee2e2; color: #991b1b; font-size: .6875rem; font-weight: 600; padding: .125rem .5rem; }
    .contrast-meter { height: .625rem; overflow: hidden; border-radius: 9999px; background: #e5e7eb; }
    .contrast-meter-fill { display: block; height: 100%; border-radius: inherit; background: #dc2626; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    a { color: #1d4ed8; }
    footer { margin-top: 3rem; padding: 1rem 0; border-top: 1px solid #e5e7eb; text-align: center; }
    @media print {
      .no-print { display: none !important; }
      body { font-size: 12px; color: #000; background: #fff; }
      main { max-width: 100%; padding: 0; }
      .shadow-sm { box-shadow: none; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; }
      thead { display: table-header-group; }
      section { page-break-before: auto; }
      h2 { page-break-after: avoid; }
      h3 { page-break-after: avoid; }
      a { color: #000; text-decoration: underline; }
      input, button, select { display: none !important; }
    }
  </style>
</head>
<body class="bg-gray-50 min-h-screen">
  <main class="max-w-4xl mx-auto py-8 px-4">
    <!-- Limit banner -->
    <div role="alert" class="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" data-testid="limit-banner">
    ${escapeHtml(limitBanner)}
  </div>

    <h1 class="text-2xl font-bold text-gray-900 mb-2">${escapeHtml(t('report.title'))}</h1>

    <!-- Metadata -->
    <div class="text-sm text-gray-600 mb-6 space-y-1">
      <p><strong>${escapeHtml(t('report.auditedUrl'))} :</strong> <a href="${escapeHtml(metadata.url)}" class="text-primary-600 hover:underline">${escapeHtml(metadata.url)}</a></p>
      <p><strong>${escapeHtml(t('report.generatedAt'))} :</strong> ${escapeHtml(metadata.date)}</p>
      <p><strong>${escapeHtml(t('report.pagesAudited'))} :</strong> ${metadata.pagesAudited}</p>
    </div>

    ${coverageSection}

    <!-- Summary cards -->
    <div class="grid grid-cols-2 gap-4 sm:grid-cols-4 mb-8">
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <p class="text-xs text-gray-500 mb-1">${escapeHtml(t('report.criteriaTotal'))}</p>
        <p class="text-2xl font-bold text-gray-900">${summary.totalCriteria}</p>
      </div>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <p class="text-xs text-gray-500 mb-1">${escapeHtml(t('report.criteriaViolation'))}</p>
        <p class="text-2xl font-bold text-red-700">${summary.violations}</p>
      </div>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <p class="text-xs text-gray-500 mb-1">${escapeHtml(t('report.criteriaPass'))}</p>
        <p class="text-2xl font-bold text-green-700">${summary.passes}</p>
      </div>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <p class="text-xs text-gray-500 mb-1">${escapeHtml(t('report.criteriaManual'))}</p>
        <p class="text-2xl font-bold text-amber-700">${summary.manual}</p>
      </div>
    </div>

    ${topIssuesSection}

    <!-- Criteria by theme -->
    <section class="mb-8">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlCriteriaDetail'))}</h2>
      ${criteriaSection}
    </section>

    ${uncoveredSection}

    ${buildContrastSection(contrastViolations ?? [])}

    ${imagesSection}

    ${framesSection}

    ${mediaSection}

    ${tablesSection}

    ${structureSection}

    ${presentationSection}

    ${navigationSection}

    ${specializedSection}

    ${journeySection}
    ${buildReviewSection(review)}

    ${comparisonSection}

    ${formsSection}

    <!-- Footer -->
    <footer class="text-center text-xs text-gray-400 mt-12 py-4 border-t border-gray-200">
      ${escapeHtml(t('report.htmlFooter'))}
    </footer>
  </main>

  <!-- Annexe data for offline use (REGLE 8) -->
  <script id="rgaaudit-data" type="application/json">${annexeDataJson}</script>
</body>
</html>`;
}

function buildReviewSection(review?: ReportReview): string {
  if (!review) return '';
  const pages = review.pages.map((page) => {
    const criteria = page.criteria.map((criterion) => {
      const history = (review.decisionHistory ?? []).filter((decision) => (
        decision.criterionId === criterion.rgaaId
          && (page.pageId && decision.pageId ? page.pageId === decision.pageId : page.url === decision.pageUrl)
      ));
      if (criterion.evidence.length === 0 && criterion.humanStatus === 'not_tested' && !criterion.comment && history.length === 0) return '';
      const proofs = criterion.evidence.map((evidence) => `<li class="mt-3 border-t border-gray-100 pt-2">
        <p><strong>${escapeHtml(evidence.proofId)}</strong> — ${escapeHtml(evidence.selector)}</p>
        <p>${escapeHtml(evidence.description)}</p>
        ${evidence.kind === 'candidate' ? `<p>${escapeHtml(t('report.reviewSource'))} : ${escapeHtml(t(`report.reviewSources.${evidence.source ?? 'unknown'}`))}${evidence.state ? ` — ${escapeHtml(t(`report.reviewStates.${evidence.state}`))}` : ''}${evidence.elementIndex !== undefined ? ` — ${escapeHtml(t('report.reviewPosition', { position: evidence.elementIndex + 1 }))}` : ''}</p>` : ''}
        ${evidence.kind === 'candidate' ? `<p>${escapeHtml(t('journey.manualReview'))}</p>` : ''}
        ${evidence.html ? `<code class="whitespace-pre-wrap">${escapeHtml(evidence.html)}</code>` : ''}
        ${evidence.context ? `<p class="whitespace-pre-wrap">${escapeHtml(evidence.context)}</p>` : ''}
        ${evidence.proof?.length ? `<p>${escapeHtml(t('report.reviewProofs'))} : ${escapeHtml(evidence.proof.join(' · '))}</p>` : ''}
        ${evidence.limits?.length ? `<p>${escapeHtml(t('report.reviewLimits'))} : ${escapeHtml(evidence.limits.join(' · '))}</p>` : ''}
        ${evidence.humanChecks?.length ? `<p>${escapeHtml(t('report.reviewHumanChecks'))} : ${escapeHtml(evidence.humanChecks.join(' · '))}</p>` : ''}
      </li>`).join('');
      return `<article class="mb-4 border border-gray-200 rounded-lg p-4">
        <h4 class="font-semibold">${escapeHtml(criterion.rgaaId)} — ${escapeHtml(criterion.title)}</h4>
        <p>${escapeHtml(t('report.journeyDecision'))} : ${escapeHtml(t(`journeyDecisionStatus.${criterion.humanStatus}`))}${criterion.reviewedAt ? ` — ${escapeHtml(criterion.reviewedAt)}` : ''}</p>
        ${criterion.comment ? `<p class="whitespace-pre-wrap">${escapeHtml(criterion.comment)}</p>` : ''}
        ${proofs ? `<ul>${proofs}</ul>` : `<p>${escapeHtml(t('report.journeyNoEvidence'))}</p>`}
        ${history.length ? `<details open><summary>${escapeHtml(t('journey.decisionHistory'))}</summary><ul>${history.map((decision) => `<li>${escapeHtml(`${t(`journeyDecisionStatus.${decision.status}`)} — ${decision.reviewedAt ?? t('journey.decisionNotReviewed')}${decision.comment ? ` — ${decision.comment}` : ''}`)}</li>`).join('')}</ul></details>` : ''}
      </article>`;
    }).join('');
    return criteria ? `<div class="mb-5"><h3 class="font-semibold mb-2">${escapeHtml(pageLabel(page.url, page.pageId))}</h3>${criteria}</div>` : '';
  }).join('');
  return pages ? `<section class="mb-8" data-testid="human-review"><h2 class="text-lg font-semibold mb-3">${escapeHtml(t('report.reviewTitle'))}</h2><p class="mb-3">${escapeHtml(t('report.reviewDescription'))}</p>${pages}</section>` : '';
}

function buildJourneySection(annex?: JourneyReportAnnex): string {
  if (!annex) return '';
  if (annex.runs.length === 0) {
    return `
      <section class="mb-8" data-testid="journey-annex">
        <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexeJourneys'))}</h2>
        <p class="text-sm text-gray-600">${escapeHtml(t('report.journeyAnnexEmpty'))}</p>
      </section>`;
  }

  const rows = annex.runs.map((run) => {
    const evidenceCount = run.run?.steps.reduce((total, step) => total + step.evidence.length, 0) ?? 0;
    const decisionCount = run.run?.decisions?.length ?? 0;
    const stepCount = run.run?.steps.length ?? 0;
    return `
      <tr>
        <td class="px-3 py-2 text-xs font-mono text-gray-700">${escapeHtml(run.runId)}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(run.journeyId)}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(t(`journeyStatus.${run.status}`))}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${stepCount}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${evidenceCount}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${decisionCount}</td>
        <td class="px-3 py-2 text-xs text-gray-500">${escapeHtml(run.finishedAt ?? run.startedAt)}</td>
      </tr>`;
  }).join('');

  const evidenceDetails = annex.runs.map((run) => {
    if (!run.run) return '';
    const steps = run.run.steps.map((step) => {
      const evidenceRows = step.evidence.map((evidence, evidenceIndex) => {
        const decisions = (run.run?.decisions ?? []).filter((decision) => (
          decision.stepId === step.stepId && decision.evidenceIndex === evidenceIndex
        ));
        const decisionText = decisions.length > 0
          ? decisions.map((decision) => `${decision.criterionId} — ${t(`journeyDecisionStatus.${decision.status}`)}${decision.reviewedAt ? ` — ${decision.reviewedAt}` : ''}${decision.comment ? ` — ${decision.comment}` : ''}`).join(' · ')
          : t('report.journeyNoDecision');
        const history = (run.run?.decisionHistory ?? []).filter((decision) => (
          decision.stepId === step.stepId && decision.evidenceIndex === evidenceIndex
        ));
        const historyDetails = history.length > 0 ? `<details open><summary>${escapeHtml(t('journey.decisionHistory'))}</summary><ul>${history.map((decision) => `<li>${escapeHtml(`${decision.criterionId} — ${t(`journeyDecisionStatus.${decision.status}`)} — ${decision.reviewedAt ?? t('journey.decisionNotReviewed')}${decision.comment ? ` — ${decision.comment}` : ''}`)}</li>`).join('')}</ul></details>` : '';
        return `
          <tr>
            <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(String(evidenceIndex + 1))}</td>
            <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(evidence.criterionIds.join(', ') || '—')}</td>
            <td class="px-3 py-2 text-xs text-gray-700 break-all"><code>${escapeHtml(evidence.selector)}</code></td>
            <td class="px-3 py-2 text-xs text-gray-700">${evidence.source ? `<strong>${escapeHtml(t(`journey.evidenceSource.${evidence.source}`))}</strong> — ${escapeHtml(t('journey.manualReview'))}<br>` : ''}<code class="whitespace-pre-wrap">${escapeHtml(evidence.html)}</code>${evidence.context ? `<div class="mt-1 text-gray-500 whitespace-pre-wrap">${escapeHtml(evidence.context)}</div>` : ''}</td>
            <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(decisionText)}${historyDetails}</td>
          </tr>`;
      }).join('');
      const contextDetails = step.context ? `
        <div class="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3" data-testid="journey-context-observation">
          <h5 class="text-xs font-semibold text-amber-900">${escapeHtml(t('journey.contextTitle'))}</h5>
          <p class="text-xs text-amber-900">${escapeHtml(step.context.changed ? t('journey.contextChanged') : t('journey.contextUnchanged'))}</p>
          <p class="text-xs text-amber-900">${escapeHtml(t('journey.criteria'))} : ${escapeHtml(step.context.criterionIds.join(', ') || '—')}</p>
          ${step.context.disclosures?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.disclosuresTitle'))}</strong> : ${step.context.disclosures.map((item) => `${escapeHtml(t(`journey.disclosureKind.${item.kind}`))} — <code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.detail)})`).join(' · ')}</p>` : ''}
          ${step.context.additionalContent?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.additionalContentTitle'))}</strong> : ${step.context.additionalContent.map((item) => `${escapeHtml(t(`journey.additionalContentTrigger.${item.trigger}`))} — <code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.detail)})`).join(' · ')}</p>` : ''}
          ${step.context.timeLimits?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.timeLimitsTitle'))}</strong> : ${step.context.timeLimits.map((item) => `${escapeHtml(t(`journey.timeLimitKind.${item.kind}`))} — <code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.detail)})`).join(' · ')}</p>` : ''}
          ${step.context.newWindows?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.newWindowsTitle'))}</strong> : ${step.context.newWindows.map((item) => `${escapeHtml(t(`journey.newWindowKind.${item.kind}`))} — <code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.detail)})`).join(' · ')}</p>` : ''}
          ${step.context.crypticContent?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.crypticContentTitle'))}</strong> : ${step.context.crypticContent.map((item) => `<code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.content)}) — ${escapeHtml(item.detail)}`).join(' · ')}</p>` : ''}
          ${step.context.animationControls?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.animationControlsTitle'))}</strong> : ${step.context.animationControls.map((item) => `${escapeHtml(t(`journey.animationControlKind.${item.kind}`))} — <code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.label)}) — ${escapeHtml(item.detail)} ; ${escapeHtml(t('journey.animationControlHumanReview'))}`).join(' · ')}</p>` : ''}
          ${step.context.scriptAlternatives?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.scriptAlternativesTitle'))}</strong> : ${step.context.scriptAlternatives.map((item) => `<code>${escapeHtml(item.selector)}</code> — ${escapeHtml(item.alternative ?? t('journey.noScriptAlternative'))} (${escapeHtml(item.detail)})`).join(' · ')}</p>` : ''}
          ${step.context.scriptControls?.length ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.scriptControlsTitle'))}</strong> : ${step.context.scriptControls.map((item) => `<code>${escapeHtml(item.selector)}</code> — ${escapeHtml(item.detail)}`).join(' · ')}</p>` : ''}
          ${step.context.disruptions.length > 0 ? `<p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.disruptionsTitle'))}</strong> : ${step.context.disruptions.map((item) => `${escapeHtml(t(`journey.${item.kind}`))} — <code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.detail)})`).join(' · ')}</p>` : ''}
          <p class="text-xs text-amber-900 mt-1"><strong>${escapeHtml(t('journey.interactionsTitle'))}</strong> : ${step.context.interactions?.length ? step.context.interactions.map((item) => `${escapeHtml(t(`journey.interactionKind.${item.kind}`))} — <code>${escapeHtml(item.selector)}</code> (${escapeHtml(item.detail)})`).join(' · ') : escapeHtml(t('journey.noInteractions'))}</p>
        </div>` : '';
      const keyboardDetails = step.keyboard ? `<div class="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><strong>${escapeHtml(t('journey.keyboardObservationTitle'))}</strong> — ${escapeHtml(t('journey.keyboardKey'))}: <code>${escapeHtml(step.keyboard.key)}</code> · ${escapeHtml(t('journey.keyboardViewport'))}: ${step.keyboard.viewport ? `${step.keyboard.viewport.width} × ${step.keyboard.viewport.height}` : '—'} · ${escapeHtml(step.keyboard.focusVisible ? t('journey.keyboardFocusVisible') : t('journey.keyboardFocusNotVisible'))} · ${escapeHtml(t('journey.manualReview'))}${step.keyboard.criterionIds.length > 0 ? `<br>${escapeHtml(t('journey.criteria'))}: ${escapeHtml(step.keyboard.criterionIds.join(', '))}` : ''}</div>` : '';
      const screenshotUrl = typeof step.screenshotUrl === 'string'
        && /^\/api\/journey-runs\/[a-zA-Z0-9_-]+\/screenshots\/[a-zA-Z0-9_.-]+\.png$/.test(step.screenshotUrl)
        ? step.screenshotUrl
        : null;
      const screenshotDetails = screenshotUrl ? `<figure class="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-2"><a href="${escapeHtml(screenshotUrl)}"><img src="${escapeHtml(screenshotUrl)}" alt="${escapeHtml(t('journey.screenshotAlt', { id: step.stepId }))}" style="max-width:240px;max-height:140px"></a><figcaption class="mt-1 text-xs text-gray-500">${escapeHtml(t('journey.screenshotThumbnail'))}</figcaption></figure>` : '';
      return `
        <div class="mb-4">
          <h4 class="text-sm font-semibold text-gray-800">${escapeHtml(t('report.journeyStep', { step: step.stepId }))} — ${escapeHtml(step.url)}</h4>
          ${keyboardDetails}
          ${contextDetails}
          ${screenshotDetails}
          ${evidenceRows.length > 0 ? `<table class="w-full text-sm text-left mt-2"><thead class="text-xs text-gray-500 uppercase bg-gray-50"><tr><th scope="col" class="px-3 py-2">#</th><th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyCriteria'))}</th><th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeySelector'))}</th><th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyProof'))}</th><th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyDecision'))}</th></tr></thead><tbody class="divide-y divide-gray-100">${evidenceRows}</tbody></table>` : `<p class="text-xs text-gray-500 mt-2">${escapeHtml(t('report.journeyNoEvidence'))}</p>`}
        </div>`;
    }).join('');
    return `<details open class="mb-4 rounded-lg border border-gray-200 bg-white p-4"><summary class="cursor-pointer text-sm font-semibold text-gray-800">${escapeHtml(run.runId)} — ${escapeHtml(run.journeyId)}</summary><div class="mt-3">${steps}</div></details>`;
  }).join('');

  return `
    <section class="mb-8" data-testid="journey-annex">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexeJourneys'))}</h2>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('report.journeyAnnexDescription'))}</p>
      <p class="text-xs text-gray-500 mb-3">${escapeHtml(t('report.journeyAnnexVersion', { version: annex.schemaVersion, date: annex.generatedAt }))}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.htmlAnnexeJourneys'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyRunId'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyId'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyStatus'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeySteps'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyEvidence'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyDecisions'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.journeyDate'))}</th>
            </tr>
          </thead>
        <tbody class="divide-y divide-gray-100">${rows}</tbody>
      </table>
      </div>
      <div class="mt-4" data-testid="journey-evidence-details">
        <h3 class="text-sm font-semibold text-gray-800 mb-2">${escapeHtml(t('report.journeyEvidenceDetails'))}</h3>
        ${evidenceDetails}
      </div>
    </section>`;
}

function buildPresentationSection(items: PresentationAnnexItem[], cueItems: PresentationCueAnnexItem[]): string {
  if (items.length === 0 && cueItems.length === 0) return '';

  const scenarioLabel = (scenario: PresentationSnapshot['scenario']): string => (
    t(`report.presentationScenario.${scenario}`)
  );
  const rows = items.map(({ url, pageId, snapshot, hiddenContent }) => `
    ${(() => {
      const hiddenSummary = hiddenContent.length > 0
        ? `<div class="mt-1">${escapeHtml(t('report.presentationHiddenSummary', { count: hiddenContent.length }))}</div><ul class="mt-1 list-disc list-inside">${hiddenContent.map((item) => `<li><code>${escapeHtml(item.selector)}</code> — ${escapeHtml(item.reasons.join(', '))}${item.focusable ? ` — ${escapeHtml(t('report.presentationHiddenFocusable'))}` : ''}</li>`).join('')}</ul>`
        : '';
      return `<tr>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(scenarioLabel(snapshot.scenario))}<br><code>${escapeHtml(snapshot.scenario)}</code></td>
      <td class="px-3 py-2 text-xs text-gray-700 break-all">${escapeHtml(pageLabel(url, pageId))}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${snapshot.viewportWidth === null || snapshot.viewportHeight === null ? '—' : `${snapshot.viewportWidth} × ${snapshot.viewportHeight}`}<br>${escapeHtml(t('report.presentationDeviceScale', { value: snapshot.devicePixelRatio ?? '—' }))}<br>${escapeHtml(t('report.presentationVisualScale', { value: snapshot.visualViewportScale ?? '—' }))}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${snapshot.documentClientWidth === null || snapshot.documentScrollWidth === null ? '—' : `${snapshot.documentScrollWidth} / ${snapshot.documentClientWidth}`}<br>${snapshot.documentScrollHeight === null || snapshot.documentClientHeight === null ? '—' : `${snapshot.documentScrollHeight} / ${snapshot.documentClientHeight}`}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${snapshot.bodyTextLength ?? '—'} / ${snapshot.visibleTextLength ?? '—'}<br>${snapshot.focusableCount ?? '—'} / ${snapshot.visibleFocusableCount ?? '—'}${snapshot.focusObservations?.length ? `<br><span class="text-amber-900">${escapeHtml(t('report.presentationFocusSummary', { count: snapshot.focusObservations.length }))}</span><br>${snapshot.focusObservations.map((focus) => `<code>${escapeHtml(focus.selector)}</code> — ${escapeHtml(focus.focusVisible ? t('report.presentationFocusVisible') : t('report.presentationFocusNotVisible'))}`).join('<br>')}` : `<br>${escapeHtml(t('report.presentationFocusNoTarget'))}`}</td>
      <td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(snapshot.flags.join(', ') || t('report.presentationNoSignal'))}<br>${escapeHtml(snapshot.note ?? t('report.presentationManualReview'))}${hiddenSummary}</td>
    </tr>`;
    })()}
  `).join('');
  const cueRows = cueItems.map(({ url, pageId, cue }) => `
    <tr>
      <td class="px-3 py-2 text-xs text-gray-700 break-all">${escapeHtml(pageLabel(url, pageId))}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(cue.kinds.map((kind) => t(`report.presentationCueKind.${kind}`)).join(', '))}<br><code>${escapeHtml(cue.selector)}</code></td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(cue.text ?? '—')}<br>${escapeHtml(cue.accessibleName ?? t('report.presentationCueNoAlternative'))}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(cue.color ?? '—')} / ${escapeHtml(cue.backgroundColor ?? '—')}<br>${escapeHtml(cue.fontSize ?? '—')} · ${escapeHtml(cue.borderRadius ?? '—')} · ${escapeHtml(cue.position ?? '—')}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${cue.dimensions ? `${cue.dimensions.width} × ${cue.dimensions.height}` : '—'}</td>
      <td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(cue.flags.join(', ') || t('report.presentationNoSignal'))}</td>
    </tr>`).join('');
  const cueSection = cueItems.length > 0 ? `
      <h3 class="text-sm font-semibold text-gray-800 mt-5 mb-2">${escapeHtml(t('report.presentationCuesTitle'))}</h3>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('report.presentationCuesDescription'))}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(t('report.presentationCuesTableScrollLabel'))}">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.presentationCuesTitle'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationPage'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationCueType'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationCueText'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationCueCss'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationCueDimensions'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationSignals'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${cueRows}</tbody>
        </table>
      </div>` : '';

  return `
    <section class="mb-8" data-testid="presentation-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexePresentation'))}</h2>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('report.presentationAnnexDescription'))}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(t('report.presentationTableScrollLabel'))}">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.htmlAnnexePresentation'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationScenarioLabel'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationPage'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationViewport'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationDocument'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationInventory'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationSignals'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
      ${cueSection}
    </section>`;
}

function buildNavigationSection(items: NavigationAnnexItem[]): string {
  if (items.length === 0) return '';

  const scenarioLabel = (kind: NavigationSystemData['kind']): string => (
    t(`report.navigationSystem.${kind}`)
  );
  const rows = items.map(({ url, pageId, system }) => `
    <tr>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(scenarioLabel(system.kind))}<br><code>${escapeHtml(system.kind)}</code></td>
      <td class="px-3 py-2 text-xs text-gray-700 break-all">${escapeHtml(pageLabel(url, pageId))}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(system.label ?? t('report.navigationNoLabel'))}<br><code>${escapeHtml(system.selector)}</code>${system.href ? `<br><code>${escapeHtml(system.href)}</code>` : ''}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${system.position ? `${system.position.top}, ${system.position.left} — ${system.position.width} × ${system.position.height}` : '—'}</td>
      <td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(system.flags.join(', ') || t('report.presentationNoSignal'))}</td>
    </tr>`).join('');

  return `
    <section class="mb-8" data-testid="navigation-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexeNavigation'))}</h2>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('report.navigationAnnexDescription'))}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(t('report.navigationTableScrollLabel'))}">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.htmlAnnexeNavigation'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.navigationSystemLabel'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationPage'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.navigationEvidence'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.navigationPosition'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.presentationSignals'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
    </section>`;
}

function buildFramesSection(frames: FrameAnnexItem[]): string {
  if (frames.length === 0) return '';

  const rows = frames.map(({ url, pageId, frame }) => {
    const evidence = frame.titleEvidence;
    return `
      <tr>
        <td class="px-3 py-2 text-xs text-gray-700"><code>${escapeHtml(frame.selector)}</code><br>${escapeHtml(pageLabel(url, pageId))}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(frame.sourceUrl ?? frame.src ?? 'Source absente')}<br>${escapeHtml(frame.origin ?? 'Origine absente')}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(frame.titleAttribute ?? (frame.titleStatus === 'absent' ? 'Titre absent' : 'Titre vide'))}</td>
        <td class="px-3 py-2 text-xs text-amber-900">${evidence ? `<details><summary>${escapeHtml(evidence.state === 'to_review' ? 'Pertinence à vérifier' : 'Non applicable')}</summary>Preuves : ${escapeHtml(evidence.proof.join(' · ') || 'aucune')}<br>Limites : ${escapeHtml(evidence.limits.join(' · ') || 'aucune')}<br>Contrôles humains : ${escapeHtml(evidence.humanChecks.join(' · ') || 'aucun')}<br>Revue humaine requise ; aucun verdict automatique.</details>` : 'Preuve de pertinence absente'}</td>
      </tr>`;
  }).join('');

  return `
    <section class="mb-8" data-testid="frames-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">Annexe — Cadres</h2>
      <p class="text-sm text-gray-600 mb-3">Les titres de cadres sont observés ; leur pertinence au regard du critère 2.2 reste une décision humaine.</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="Annexe Cadres — faites défiler horizontalement pour consulter toutes les colonnes">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">Annexe Cadres</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200"><tr>
            <th scope="col" class="px-3 py-2">Cadre et page</th>
            <th scope="col" class="px-3 py-2">Source et origine</th>
            <th scope="col" class="px-3 py-2">Titre</th>
            <th scope="col" class="px-3 py-2">Pertinence RGAA 2.2</th>
          </tr></thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
    </section>`;
}

function buildImagesSection(images: ImageAnnexItem[]): string {
  if (images.length === 0) return '';

  const rows = images.map(({ url, pageId, image }) => {
    const evidence = image.evidence?.map((item) => `
      <li>
        <strong>${escapeHtml(item.criterionId)}</strong> — ${escapeHtml(item.state)}<br>
        Preuves techniques : ${escapeHtml(item.proof.join(' · ') || 'aucune')}<br>
        <span class="text-amber-900">Limites : ${escapeHtml(item.limits.join(' · ') || 'aucune')}</span>
        ${item.humanChecks?.length ? `<br><span class="text-amber-900">Validation humaine : ${escapeHtml(item.humanChecks.join(' · '))}</span>` : ''}
      </li>`).join('') ?? '';
    return `
      <tr>
        <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(image.tagName)}<br><code>${escapeHtml(image.selector)}</code><br><span class="text-gray-500">${escapeHtml(pageLabel(url, pageId))}</span></td>
        <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(image.altAttribute ?? 'Alt absent')}<br>${escapeHtml(image.detailedDescription ?? 'Aucune description détaillée candidate')}</td>
        <td class="px-3 py-2 text-xs text-gray-700">${evidence ? `<ul class="space-y-1">${evidence}</ul>` : escapeHtml(t('annexes.images.noEvidence'))}</td>
        <td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(t('annexes.images.humanReview'))}<br>${escapeHtml(image.manualChecks?.join(' ') ?? '')}</td>
      </tr>`;
  }).join('');

  return `
    <section class="mb-8" data-testid="images-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('annexes.images.title'))}</h2>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('annexes.images.evidenceDescription'))}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(t('annexes.images.tableScrollLabel'))}">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('annexes.images.title'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">Image et page</th>
              <th scope="col" class="px-3 py-2">Alternative</th>
              <th scope="col" class="px-3 py-2">Preuves 1.4 à 1.8</th>
              <th scope="col" class="px-3 py-2">Revue humaine</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
    </section>`;
}

function buildMediaSection(media: MediaAnnexItem[]): string {
  if (media.length === 0) return '';

  const renderEvidence = (item: MediaData): string => {
    if (!item.evidence?.length) return escapeHtml(t('annexes.media.noEvidence'));
    const entries = item.evidence.map((evidence) => `
      <li>
        <strong>${escapeHtml(evidence.criterionId)}</strong> — ${escapeHtml(t(`annexes.media.evidenceStates.${evidence.state}`))}<br>
        Preuves : ${escapeHtml(evidence.proof.join(' · ') || 'aucune')}<br>
        <span class="text-amber-900">Limites : ${escapeHtml(evidence.limits.join(' · ') || 'aucune')}</span>
        ${evidence.humanChecks?.length ? `<br><span class="text-amber-900">Validation humaine : ${escapeHtml(evidence.humanChecks.join(' · '))}</span>` : ''}
      </li>`).join('');
    return `<ul class="space-y-1">${entries}</ul>`;
  };

  const rows = media.map(({ url, pageId, item }) => `
    <tr>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.kind)}<br><code>${escapeHtml(item.selector)}</code></td>
      <td class="px-3 py-2 text-xs text-gray-700 break-all">${escapeHtml(item.sources.join(', ') || 'Source absente')}</td>
      <td class="px-3 py-2 text-xs text-gray-700">
        <div>${escapeHtml(item.accessibleName ?? item.fallbackText ?? 'Aucune alternative observée')}</div>
        <div class="text-gray-500">Sources d’alternative : ${escapeHtml(item.alternativeSources.join(', ') || 'aucune')}</div>
        <div class="text-gray-500">Contexte : ${escapeHtml(item.surroundingText || 'aucun')}</div>
      </td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.tracks.map((track) => `${track.kind}${track.srcLang ? ` (${track.srcLang})` : ''}`).join(', ') || 'Aucune piste déclarée')}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${renderEvidence(item)}</td>
      <td class="px-3 py-2 text-xs text-amber-900">
        <div>Revue humaine requise</div>
        <div>Contrôles : ${item.controls ? 'oui' : 'non'} · Autoplay : ${item.autoplay ? 'oui' : 'non'}</div>
        <div>Critères : ${escapeHtml(item.criterionIds.join(', '))}</div>
        <div>${escapeHtml(item.manualChecks.join(' '))}</div>
        <div>Signaux : ${escapeHtml(item.flags.join(', ') || 'aucun')}</div>
        <span class="text-gray-500">${escapeHtml(pageLabel(url, pageId))}</span>
      </td>
    </tr>`).join('');

  return `
    <section class="mb-8" data-testid="media-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexeMedia'))}</h2>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('annexes.media.description'))}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(t('annexes.media.tableScrollLabel'))}">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.htmlAnnexeMedia'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.media.colType'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.media.colSource'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.media.colAlternatives'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.media.colTracks'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.media.colEvidence'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.media.manualChecks'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
    </section>`;
}

function buildTablesSection(items: TableAnnexItem[]): string {
  if (items.length === 0) return '';

  const kindLabel = (kind: StructureTableData['tableKind']): string => {
    if (kind === 'data_candidate') return t('report.tableKindData');
    if (kind === 'presentation_candidate') return t('report.tableKindPresentation');
    return t('report.tableKindUndetermined');
  };
  const rows = items.map(({ url, pageId, table }) => `
    <tr>
      <td class="px-3 py-2 text-xs text-gray-700 break-all">${escapeHtml(pageLabel(url, pageId))}<br><code>${escapeHtml(table.selector)}</code></td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(kindLabel(table.tableKind))}<br>${escapeHtml(table.captionText ?? t('report.tableNoCaption'))}<br><span class="text-gray-500">${escapeHtml(table.summaryText ?? t('report.tableNoSummary'))}</span></td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(t('report.tableObservedFeatures'))} : ${escapeHtml(table.dataFeatures.join(', ') || 'aucune')}<br>${escapeHtml(table.complexitySignals?.join(', ') || t('report.tableNoComplexity'))}<br>${escapeHtml(table.flags.join(', ') || t('report.presentationNoSignal'))}</td>
      <td class="px-3 py-2 text-xs text-gray-700 whitespace-pre-wrap">${escapeHtml(table.linearizedText ?? '—')}</td>
      <td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(t('report.tableReviewRequired'))}</td>
    </tr>`).join('');

  return `
    <section class="mb-8" data-testid="tables-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexeTables'))}</h2>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('report.tablesAnnexDescription'))}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(t('report.tablesTableScrollLabel'))}">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.htmlAnnexeTables'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.tableSelectorPage'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.tableClassification'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.tableSignals'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.tableLinearized'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.tableReview'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
    </section>`;
}

function buildStructureSection(items: StructureAnnexItem[]): string {
  if (items.length === 0) return '';

  const renderTable = (caption: string, headers: string[], rows: string[]): string => {
    if (rows.length === 0) return '';
    return `
      <div class="mt-4 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(`${caption} — faites défiler horizontalement pour consulter toutes les colonnes`)}">
        <table class="w-full min-w-[900px] text-sm text-left">
          <caption class="sr-only">${escapeHtml(caption)}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200"><tr>${headers.map((header) => `<th scope="col" class="px-3 py-2">${escapeHtml(header)}</th>`).join('')}</tr></thead>
          <tbody class="divide-y divide-gray-100">${rows.join('')}</tbody>
        </table>
      </div>`;
  };

  const pages = items.map(({ url, pageId, structure }) => {
    const page = pageLabel(url, pageId);
    const languageRows = (structure.languages ?? []).map((item) => `
      <tr><td class="px-3 py-2 text-xs text-gray-700"><code>${escapeHtml(item.selector)}</code><br>${escapeHtml(item.tagName)}</td><td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.text || 'Texte direct absent')}</td><td class="px-3 py-2 text-xs text-gray-700">déclarée : ${escapeHtml(item.declaredLanguage ?? 'absente')}<br>effective : ${escapeHtml(item.effectiveLanguage ?? 'absente')}<br>source : ${escapeHtml(item.languageSource)}</td><td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(item.flags.join(', ') || 'aucun')}<br>Revue humaine requise</td></tr>`);
    const directionRows = (structure.directions ?? []).map((item) => `
      <tr><td class="px-3 py-2 text-xs text-gray-700"><code>${escapeHtml(item.selector)}</code><br>${escapeHtml(item.tagName)}</td><td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.text || 'Texte direct absent')}</td><td class="px-3 py-2 text-xs text-gray-700">dir : ${escapeHtml(item.dirAttribute ?? 'absent')}<br>effective : ${escapeHtml(item.effectiveDirection ?? 'absente')}<br>CSS : ${escapeHtml(item.cssDirection ?? 'absente')}<br>unicode-bidi : ${escapeHtml(item.unicodeBidi ?? 'absent')}</td><td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(item.flags.join(', ') || 'aucun')}<br>Revue humaine requise</td></tr>`);
    const regionRows = (structure.regions ?? []).map((item) => `
      <tr><td class="px-3 py-2 text-xs text-gray-700"><code>${escapeHtml(item.selector)}</code><br>${escapeHtml(item.tagName)}</td><td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.role ?? 'rôle implicite')}<br>Nom : ${escapeHtml(item.accessibleName ?? 'absent')}</td><td class="px-3 py-2 text-xs text-gray-700">Parent : ${escapeHtml(item.parentSelector ?? 'aucun')}<br>Profondeur : ${item.depth}<br>Régions enfants : ${item.childRegionCount}</td><td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(item.flags.join(', ') || 'aucun')}<br>Revue humaine requise</td></tr>`);
    const citationRows = (structure.citations ?? []).map((item) => `
      <tr><td class="px-3 py-2 text-xs text-gray-700"><code>${escapeHtml(item.selector)}</code><br>${escapeHtml(item.tagName)}</td><td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.kind)}</td><td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.text || 'Texte absent')}<br>cite : ${escapeHtml(item.citeAttribute ?? 'absent')}</td><td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(item.flags.join(', ') || 'aucun')}<br>Revue humaine requise</td></tr>`);

    return `
      <article class="rounded-xl border border-gray-200 bg-white p-4">
        <h3 class="text-sm font-semibold text-gray-900">${escapeHtml(page)}</h3>
        <p class="mt-1 text-xs text-gray-600">Flags de page : ${escapeHtml(structure.pageFlags.join(', ') || 'aucun')}<br>Styles : ${structure.styles.stylesheetCount} feuille(s), ${structure.styles.inlineStyleCount} style(s) inline, ${structure.styles.presentationMarkupCount} élément(s) de présentation<br>Signaux de style : ${escapeHtml(structure.styles.flags.join(', ') || 'aucun')}</p>
        ${renderTable('Langues — RGAA 8.7', ['Élément', 'Texte direct', 'Langue', 'Signaux'], languageRows)}
        ${renderTable('Directions — RGAA 8.10', ['Élément', 'Texte direct', 'Déclarations', 'Signaux'], directionRows)}
        ${renderTable('Régions — RGAA 9.2', ['Élément', 'Rôle et nom', 'Hiérarchie', 'Signaux'], regionRows)}
        ${renderTable('Citations — RGAA 9.4', ['Élément', 'Type', 'Contenu', 'Signaux'], citationRows)}
        <p class="mt-4 text-xs text-amber-900">Les observations sont des preuves candidates. La langue, la direction, la structure des régions et la nature des citations doivent être vérifiées humainement ; aucun verdict automatique n’est produit.</p>
      </article>`;
  }).join('');

  return `
    <section class="mb-8" data-testid="structure-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">Annexe — Langue, direction, structure et citations</h2>
      <p class="text-sm text-gray-600 mb-3">Preuves candidates pour les critères RGAA 8.7, 8.10, 9.2 et 9.4. Les titres et la structure DOM sont observés sans conclure à la conformité.</p>
      <div class="space-y-4">${pages}</div>
    </section>`;
}

function buildSpecializedContentSection(items: SpecializedAnnexItem[]): string {
  if (items.length === 0) return '';

  const reviewCount = items.filter(({ item }) => item.status === 'review_required').length;
  const rows = items.map(({ url, pageId, item }) => {
    const documentEvidence = item.kind === 'document' && item.documentEvidence
      ? `<details class="mt-1"><summary>Contrôles document (13.3–13.4)</summary><span>État : ${escapeHtml(item.documentEvidence.state === 'to_review' ? 'à vérifier' : item.documentEvidence.state)}<br>MIME déclaré : ${escapeHtml(item.documentEvidence.declaredMime ?? 'non observé')}<br>Taille déclarée : ${escapeHtml(item.documentEvidence.declaredSizeBytes === null ? 'non observée' : `${item.documentEvidence.declaredSizeBytes} octets`)}<br>Téléchargement : ${escapeHtml(item.documentEvidence.downloadDeclared ? 'attribut observé' : 'non observé')}<br>Extension : ${escapeHtml(item.documentEvidence.sourceExtension ? `.${item.documentEvidence.sourceExtension}` : 'non observée')}<br>Analyse locale : non exécutée automatiquement</span><br>Preuves : ${escapeHtml(item.documentEvidence.proof.join(' · ') || 'aucune')}<br><span class="text-amber-900">Limites : ${escapeHtml(item.documentEvidence.limits.join(' · ') || 'aucune')}<br>Validation humaine : ${escapeHtml(item.documentEvidence.humanChecks.join(' · ') || 'aucune')}<br>Revue humaine requise ; aucun verdict automatique.</span></details>`
      : '';
    return `
    <tr>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.kind)}<br><code>${escapeHtml(item.selector)}</code></td>
      <td class="px-3 py-2 text-xs text-gray-700 break-all">${escapeHtml(item.source ?? 'Source absente')}<br>${escapeHtml(item.label ?? (item.context || 'Aucun libellé observé'))}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.evidence.join(', ') || 'Aucune preuve complémentaire observée')}${documentEvidence}</td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(item.criterionIds.join(', '))}</td>
      <td class="px-3 py-2 text-xs text-amber-900">${escapeHtml(t('annexes.specialized.reviewRequired'))}<br>${escapeHtml(item.flags.join(', ') || 'aucun signal')}<br><span class="text-gray-500">${escapeHtml(pageLabel(url, pageId))}</span></td>
    </tr>`;
  }).join('');

  return `
    <section class="mb-8" data-testid="specialized-content-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexeSpecialized'))}</h2>
      <p class="text-sm text-gray-600 mb-3">${escapeHtml(t('annexes.specialized.description'))}</p>
      <p class="text-xs text-amber-900 mb-3">${escapeHtml(t('annexes.specialized.reviewRequired'))}: ${reviewCount}</p>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto" role="region" tabindex="0" aria-label="${escapeHtml(`${t('annexes.specialized.title')} — faites défiler horizontalement pour consulter toutes les colonnes`)}">
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.htmlAnnexeSpecialized'))}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.specialized.colType'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.specialized.colSource'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.specialized.colEvidence'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.specialized.colCriteria'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('annexes.specialized.colStatus'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
    </section>`;
}

function buildComparisonSection(comparisons: ComparisonItem[]): string {
  if (comparisons.length === 0) return '';
  const rows = comparisons.map((comparison) => `
    <tr>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(pageLabel(comparison.before.url, comparison.before.pageId))}<br><span class="text-gray-500">${escapeHtml(comparison.before.observedAt ?? 'Horodatage absent')}${comparison.before.stepId ? `<br>${escapeHtml(t('results.comparisonStep'))} : ${escapeHtml(comparison.before.stepId)}` : ''}</span></td>
      <td class="px-3 py-2 text-xs text-gray-700">${escapeHtml(pageLabel(comparison.after.url, comparison.after.pageId))}<br><span class="text-gray-500">${escapeHtml(comparison.after.observedAt ?? 'Horodatage absent')}${comparison.after.stepId ? `<br>${escapeHtml(t('results.comparisonStep'))} : ${escapeHtml(comparison.after.stepId)}` : ''}</span></td>
      <td class="px-3 py-2 text-xs ${comparison.changed ? 'text-amber-900' : 'text-green-800'}">${!comparison.before.available || !comparison.after.available ? escapeHtml(t('results.comparisonUnavailable')) : comparison.changed ? escapeHtml(t('results.comparisonChanged')) : escapeHtml(t('results.comparisonNoSelectorChange'))}<br>${escapeHtml(t('results.comparisonAdded'))} : ${escapeHtml(comparison.added.join(', ') || 'aucun')}<br>${escapeHtml(t('results.comparisonRemoved'))} : ${escapeHtml(comparison.removed.join(', ') || 'aucune')}${(comparison.updated ?? []).length > 0 ? `<br>${escapeHtml(t('results.comparisonUpdated'))} : ${escapeHtml((comparison.updated ?? []).map((change) => `${change.key} (${change.fields.join(', ')})`).join(' · '))}` : ''}</td>
    </tr>`).join('');

  return `
    <section class="mb-8" data-testid="comparison-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('results.comparisonTitle'))}</h2>
      <table class="w-full text-sm text-left">
        <caption class="sr-only">Comparaison des observations entre pages ou états</caption>
        <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
          <tr><th scope="col" class="px-3 py-2">${escapeHtml(t('results.comparisonBefore'))}</th><th scope="col" class="px-3 py-2">${escapeHtml(t('results.comparisonAfter'))}</th><th scope="col" class="px-3 py-2">${escapeHtml(t('results.comparisonChanged'))}</th></tr>
        </thead>
        <tbody class="divide-y divide-gray-100">${rows}</tbody>
      </table>
    </section>`;
}

function buildFormsSection(forms: FormAnnexItem[]): string {
  if (forms.length === 0) return '';

  const sections = forms.map(({ url, pageId, form }) => {
    const rows = form.controls.map((control) => `
      <tr>
        <td class="px-3 py-2 font-mono text-xs text-gray-700">${escapeHtml(control.selector)}</td>
        <td class="px-3 py-2 text-sm text-gray-700">${escapeHtml(control.label ?? t('annexes.forms.labelAbsent'))}</td>
        <td class="px-3 py-2 text-sm text-gray-700">${escapeHtml(control.helpText ?? t('annexes.forms.helpAbsent'))}</td>
        <td class="px-3 py-2 text-sm text-gray-700">${escapeHtml(control.errorMessage ?? t('annexes.forms.errorAbsent'))}${control.validationConstraints?.length ? `<br><span class="text-xs">Contraintes : ${escapeHtml(control.validationConstraints.join(', '))}</span>` : ''}${control.validationMessage ? `<br><span class="text-xs">Message d’erreur référencé observé : ${escapeHtml(control.validationMessage)}</span>` : ''}${control.sensitive ? '<br><span class="text-xs text-amber-900">Champ sensible candidat — revue humaine requise</span>' : ''}</td>
      </tr>`).join('');
    return `
      <section class="mb-8">
        <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.htmlAnnexeForms'))}</h2>
        <p class="text-xs text-gray-600 mb-2">${escapeHtml(pageLabel(url, pageId))} · ${escapeHtml(form.selector)}</p>
        ${form.flags.length > 0 ? `<p class="text-xs text-amber-900 mb-2">Soumission : ${escapeHtml(form.flags.join(', '))} — aucune soumission exécutée par la collecte.</p>` : ''}
        <table class="w-full text-sm text-left">
          <caption class="sr-only">${escapeHtml(t('report.htmlAnnexeForms'))} ${escapeHtml(form.selector)}</caption>
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.htmlFormField'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.htmlFormLabel'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.htmlFormHelp'))}</th>
              <th scope="col" class="px-3 py-2">${escapeHtml(t('report.htmlFormError'))}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
        ${(form.submitControls ?? []).length > 0 ? `<p class="mt-2 text-xs text-amber-900">Contrôles de soumission : ${escapeHtml((form.submitControls ?? []).join(', '))} — aucune soumission exécutée.</p>` : ''}
        ${(form.groups ?? []).length > 0 ? `<h3 class="text-sm font-semibold text-gray-800 mt-4">Groupes de champs</h3><ul class="mt-2 list-disc list-inside text-xs text-amber-900">${(form.groups ?? []).map((group) => `<li><code>${escapeHtml(group.selector)}</code> — ${escapeHtml(group.legend ?? 'Légende absente')} — ${escapeHtml(group.controlSelectors.join(', ') || 'Aucun champ')} — Revue humaine requise</li>`).join('')}</ul>` : ''}
      </section>`;
  }).join('');

  return sections;
}

function buildContrastSection(violations: ContrastViolationItem[]): string {
  if (violations.length === 0) return '';

  const rows = violations.map((v) => {
    const actual = Number.parseFloat(v.contrastRatio.replace(',', '.'));
    const required = Number.parseFloat(v.expectedContrastRatio.replace(',', '.'));
    const percentage = Number.isFinite(actual) && Number.isFinite(required) && required > 0
      ? Math.min(100, Math.max(0, (actual / required) * 100))
      : 0;
    const gaugeLabel = t('report.contrastGaugeLabel', {
      actual: v.contrastRatio,
      required: v.expectedContrastRatio,
    });

    return `
    <tr>
      <td class="px-3 py-2 font-mono text-xs text-gray-500">${escapeHtml(v.rgaaId)}</td>
      <td class="px-3 py-2 text-xs text-gray-700 break-all">${escapeHtml(v.selector)}</td>
      <td class="px-3 py-2 text-xs text-gray-700">
        <div class="contrast-result">
          <strong class="text-red-800">${escapeHtml(v.contrastRatio)}</strong>
          <span class="contrast-badge">${escapeHtml(t('report.contrastInsufficient'))}</span>
        </div>
        <div class="contrast-meter" role="meter" aria-label="${escapeHtml(gaugeLabel)}" aria-valuemin="0" aria-valuemax="${Number.isFinite(required) ? required : 0}" aria-valuenow="${Number.isFinite(actual) ? actual : 0}" aria-valuetext="${escapeHtml(gaugeLabel)}">
          <span class="contrast-meter-fill" style="width: ${percentage}%"></span>
        </div>
      </td>
      <td class="px-3 py-2 text-xs font-semibold text-gray-800">${escapeHtml(v.expectedContrastRatio)}</td>
      <td class="px-3 py-2 text-xs text-gray-500 break-all">${escapeHtml(pageLabel(v.pageUrl, v.pageId))}</td>
    </tr>`;
  }).join('');

  return `
    <section class="mb-8" data-testid="contrast-section">
      <h2 class="text-lg font-semibold text-gray-900 mb-3">${escapeHtml(t('report.contrastDetail'))}</h2>
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table class="w-full text-sm text-left">
          <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
            <tr>
              <th class="px-3 py-2">${escapeHtml(t('report.htmlColId'))}</th>
              <th class="px-3 py-2">${escapeHtml(t('report.contrastSelector'))}</th>
              <th class="px-3 py-2">${escapeHtml(t('report.contrastRatio'))}</th>
              <th class="px-3 py-2">${escapeHtml(t('report.contrastRequired'))}</th>
              <th class="px-3 py-2">Page</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">${rows}</tbody>
        </table>
      </div>
    </section>`;
}

/** Reset locale cache — for testing only */
export function _resetLocaleCache(): void {
  cachedLocale = null;
}
