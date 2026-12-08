import { type NextRequest } from 'next/server';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { getTranslations } from 'next-intl/server';
import { AppError, caseQuestionRows, getCase, listCaseInsights } from '@casestudyhub/core';
import { requirePermission } from '@casestudyhub/core/auth/authorize';
import { respondWithError } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

/**
 * A case's knowledge, taken away: the question bank as a spreadsheet, or a
 * published reading with the bank behind it as a Word document. Staff only,
 * and never with a student's name in it.
 *
 *   ?format=csv                    the bank, every question
 *   ?format=docx[&version=3]       a reading (the newest unless one is named)
 */
export async function GET(request: NextRequest, context: { params: Promise<{ caseId: string }> }) {
  try {
    await requirePermission('case.upload');
    const { caseId } = await context.params;
    const caseStudy = await getCase(caseId);
    if (!caseStudy) throw new AppError('NOT_FOUND', 'errors.caseNotFound');

    const url = new URL(request.url);
    const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'vi';
    const t = await getTranslations({ locale, namespace: 'caseKnowledge.export' });
    const tCategory = await getTranslations({ locale, namespace: 'questions.categories' });
    const rows = await caseQuestionRows(caseId);
    const base = `${caseStudy.caseCode}-${caseStudy.title}`.replace(/[^\p{L}\p{N}]+/gu, '-');

    if (url.searchParams.get('format') === 'csv') {
      const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
      const csv = [
        [t('question'), t('type'), t('importance'), t('interest'), t('answer'), t('notInCase')],
        ...rows.map((row) => [
          row.question,
          tCategory(row.category),
          row.importance,
          row.interest,
          row.answer,
          row.notInCase ? t('yes') : '',
        ]),
      ]
        .map((line) => line.map(cell).join(','))
        .join('\r\n');
      // The byte-order mark is what makes Excel read the file as UTF-8, and
      // so read Vietnamese as Vietnamese.
      return new Response(`﻿${csv}`, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${base}-questions.csv`)}`,
        },
      });
    }

    const versions = await listCaseInsights(caseId);
    const wanted = Number(url.searchParams.get('version'));
    const insight = Number.isInteger(wanted)
      ? (versions.find((version) => version.version === wanted) ?? versions[0])
      : versions[0];

    const heading = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_2 });
    const bullets = (items: readonly string[]) =>
      items.length === 0
        ? [new Paragraph({ children: [new TextRun({ text: t('none'), italics: true })] })]
        : items.map((item) => new Paragraph({ text: item, bullet: { level: 0 } }));

    const body: (Paragraph | Table)[] = [
      new Paragraph({ text: caseStudy.title, heading: HeadingLevel.TITLE }),
      new Paragraph({
        children: [
          new TextRun({ text: `${caseStudy.caseCode} · `, bold: true }),
          new TextRun(
            insight
              ? t('versionLine', {
                  version: insight.version,
                  cohort: insight.cohortLabel,
                  by: insight.publishedByName,
                  when: insight.publishedAt.slice(0, 10),
                })
              : t('noVersion'),
          ),
        ],
      }),
    ];

    if (insight) {
      body.push(
        new Paragraph({
          text: t('basis', {
            questions: insight.basis.questions,
            classes: insight.basis.classes,
            comments: insight.basis.comments,
            notInCase: insight.basis.notInCase,
          }),
        }),
        heading(t('topics')),
        ...insight.topics.flatMap((topic) => [
          new Paragraph({
            children: [
              new TextRun({ text: topic.title, bold: true }),
              new TextRun({ text: ` (${t('weight', { weight: topic.weight })})` }),
            ],
          }),
          ...(topic.summary ? [new Paragraph({ text: topic.summary })] : []),
        ]),
        heading(t('misconceptions')),
        ...bullets(insight.misconceptions),
        heading(t('caseGaps')),
        ...bullets(insight.caseGaps),
        heading(t('discussionQuestions')),
        ...bullets(insight.discussionQuestions),
        heading(t('caseAdditions')),
        ...bullets(insight.caseAdditions),
        heading(t('faq')),
        ...(insight.faq.length === 0
          ? bullets([])
          : insight.faq.flatMap((item) => [
              new Paragraph({ children: [new TextRun({ text: item.question, bold: true })] }),
              new Paragraph({ text: item.answer }),
            ])),
      );
    }

    const headerCell = (text: string) =>
      new TableCell({
        children: [new Paragraph({ children: [new TextRun({ text, bold: true })] })],
      });
    // The ten questions every cohort so far most wanted answered, before the
    // whole bank: the rows arrive heaviest first.
    if (rows.length > 0) {
      body.push(
        heading(t('top', { count: Math.min(rows.length, 10) })),
        ...rows.slice(0, 10).flatMap((row, index) => [
          new Paragraph({
            children: [new TextRun({ text: `${index + 1}. ${row.question}`, bold: true })],
          }),
          ...(row.answer ? [new Paragraph({ text: row.answer })] : []),
        ]),
      );
    }
    body.push(
      heading(t('bank', { count: rows.length })),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              headerCell(t('question')),
              headerCell(t('importance')),
              headerCell(t('answer')),
            ],
          }),
          ...rows.map(
            (row) =>
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph(row.question)] }),
                  new TableCell({
                    children: [
                      new Paragraph({
                        text: String(row.importance),
                        alignment: AlignmentType.CENTER,
                      }),
                    ],
                  }),
                  new TableCell({
                    children: [
                      new Paragraph(
                        row.answer || (row.notInCase ? t('notInCase') : t('notAnswered')),
                      ),
                    ],
                  }),
                ],
              }),
          ),
        ],
      }),
    );

    const document = new Document({
      creator: 'CaseStudy Hub',
      title: caseStudy.title,
      styles: { default: { document: { run: { font: 'Arial', size: 22 } } } },
      sections: [{ children: body }],
    });
    const buffer = await Packer.toBuffer(document);
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${base}-knowledge.docx`)}`,
      },
    });
  } catch (error) {
    return respondWithError(error);
  }
}
